import process from 'node:process';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const backendRoot = path.join(repoRoot, 'backend');

const loadEnvFile = (filePath) => {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/u)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex <= 0) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();

    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
};

loadEnvFile(path.join(repoRoot, '.env'));

const trimTrailingSlash = (value) => String(value || '').replace(/\/+$/, '');

const apiBase = trimTrailingSlash(
  process.env.PREFLIGHT_API_URL ||
  process.env.SMOKE_API_URL ||
  process.env.API_URL ||
  process.env.VITE_API_URL ||
  'http://localhost:5001',
);

const frontendBase = trimTrailingSlash(
  process.env.PREFLIGHT_FRONTEND_URL ||
  process.env.SMOKE_FRONTEND_URL ||
  process.env.FRONTEND_URL ||
  'http://localhost:8080',
);

const args = new Set(process.argv.slice(2));
const skipBackendTests = args.has('--skip-backend-tests');
const skipFrontendBuild = args.has('--skip-frontend-build');
const skipSchemaValidation = args.has('--skip-schema-validation');
const skipSmoke = args.has('--skip-smoke');

const log = (message) => {
  process.stdout.write(`${message}\n`);
};

const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const quoteWindowsArg = (value) => {
  const stringValue = String(value);
  if (!/[\s"]/u.test(stringValue)) {
    return stringValue;
  }

  return `"${stringValue.replace(/"/g, '\\"')}"`;
};

const runCommand = (command, commandArgs, options = {}) => new Promise((resolve, reject) => {
  const isWindowsCmd = process.platform === 'win32' && command.toLowerCase().endsWith('.cmd');
  const executable = isWindowsCmd ? 'cmd.exe' : command;
  const executableArgs = isWindowsCmd
    ? ['/d', '/s', '/c', [command, ...commandArgs].map(quoteWindowsArg).join(' ')]
    : commandArgs;

  const child = spawn(executable, executableArgs, {
    stdio: 'inherit',
    shell: false,
    ...options,
  });

  child.on('error', reject);
  child.on('exit', (code) => {
    if (code === 0) {
      resolve();
      return;
    }

    reject(new Error(`${command} ${commandArgs.join(' ')} exited with code ${code}`));
  });
});

const fetchJson = async (url) => {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
  });

  const text = await response.text();
  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  return { response, data };
};

const expect = (condition, message, details = null) => {
  if (!condition) {
    const suffix = details ? ` ${JSON.stringify(details)}` : '';
    fail(`FAIL: ${message}${suffix}`);
  }
};

const checkHealthEndpoint = async (url, expectedStatus = 200) => {
  const result = await fetchJson(url);
  expect(result.response.status === expectedStatus, `${url} must return ${expectedStatus}`, {
    status: result.response.status,
    body: result.data,
  });
  expect(Boolean(result.response.headers.get('x-request-id')), `${url} must include X-Request-Id`);
  return result.data;
};

const isLocalSchemaValidationTarget = () => {
  const nodeEnv = String(process.env.NODE_ENV || 'development').trim().toLowerCase();
  const dbHost = String(process.env.DB_HOST || '').trim();
  const dbPort = Number.parseInt(String(process.env.DB_PORT || '3306'), 10);
  const safeHosts = new Set(['127.0.0.1', 'localhost', '::1', 'mysql']);
  const safePorts = new Set([3306, 3307]);

  return nodeEnv !== 'production' && safeHosts.has(dbHost) && safePorts.has(dbPort);
};

const main = async () => {
  log(`Preflight target API: ${apiBase}`);
  log(`Preflight target frontend: ${frontendBase}`);

  if (!skipBackendTests) {
    log('STEP: Running backend tests');
    await runCommand('npm.cmd', ['test'], { cwd: backendRoot });
  }

  if (!skipFrontendBuild) {
    log('STEP: Running frontend production build');
    await runCommand('npm.cmd', ['run', 'build'], { cwd: repoRoot });
  }

  if (!skipSchemaValidation && isLocalSchemaValidationTarget()) {
    log('STEP: Running local database schema validation');
    await runCommand('npm.cmd', ['run', 'validate:schema:local'], { cwd: backendRoot });
  } else if (skipSchemaValidation) {
    log('SKIP: local database schema validation skipped by flag');
  } else {
    log('SKIP: local database schema validation skipped because target is not a safe local database');
  }

  log('STEP: Checking backend health, readiness, and liveness');
  const health = await checkHealthEndpoint(`${apiBase}/health`);
  await checkHealthEndpoint(`${apiBase}/readyz`);
  await checkHealthEndpoint(`${apiBase}/livez`);
  log(`PASS: backend probes healthy (database=${health?.services?.database ?? 'unknown'}, scheduler=${health?.services?.notification_scheduler ?? 'unknown'})`);

  log('STEP: Checking frontend proxy health');
  await checkHealthEndpoint(`${frontendBase}/api/health`);
  log('PASS: frontend proxy reaches backend health endpoint');

  if (!skipSmoke) {
    log('STEP: Running runtime smoke flow');
    await runCommand('node', ['./scripts/runtime-smoke.mjs'], {
      cwd: repoRoot,
      env: {
        ...process.env,
        SMOKE_API_URL: apiBase,
        SMOKE_FRONTEND_URL: frontendBase,
      },
    });
  }

  log('Preflight deployment checks completed successfully.');
};

main().catch((error) => {
  fail(`FAIL: preflight deploy script crashed: ${error instanceof Error ? error.message : String(error)}`);
});
