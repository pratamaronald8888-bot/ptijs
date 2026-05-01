import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { StoryFetcher } from './lib/story-fetcher.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'output');

const INPUT_JSON = path.join(OUTPUT_DIR, 'dhammapada.json');
const OUTPUTS = {
  json: path.join(OUTPUT_DIR, 'dhammapada.backfilled.json'),
  csv: path.join(OUTPUT_DIR, 'dhammapada.backfilled.csv'),
  sql: path.join(OUTPUT_DIR, 'dhammapada.backfilled.sql'),
  log: path.join(OUTPUT_DIR, 'errors.backfill.log'),
  summary: path.join(OUTPUT_DIR, 'backfill-summary.json'),
};

const STORY_SOURCE_NAME = 'Samaggi Phala';
const CONCURRENCY = 4;
const logLines = [];

function nowIso() {
  return new Date().toISOString();
}

function log(message, meta = {}) {
  const line = `[${nowIso()}] ${message}${Object.keys(meta).length ? ` | ${JSON.stringify(meta)}` : ''}`;
  logLines.push(line);
  console.log(line);
}

function normalizeString(value = '') {
  return String(value ?? '').trim();
}

function csvEscape(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

function sqlEscape(value) {
  if (value === null || value === undefined || value === '') {
    return 'NULL';
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }

  return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
}

async function writeText(filePath, content) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, 'utf8');
}

async function readDataset() {
  const raw = await fs.readFile(INPUT_JSON, 'utf8');
  return JSON.parse(raw);
}

function enrichExistingRecord(record) {
  const hasStoryUrl = normalizeString(record.story_url) !== '';
  const hasStoryText = normalizeString(record.story_text) !== '';

  return {
    ...record,
    story_status: hasStoryUrl ? (hasStoryText ? 'success' : 'failed') : 'skipped_no_story_url',
    story_error_message: hasStoryText ? '' : 'Story text was empty in existing dataset',
    story_source_url: hasStoryText ? record.story_url : '',
    story_source_name: hasStoryText ? STORY_SOURCE_NAME : '',
    story_fetch_method: hasStoryText ? 'existing' : '',
    story_last_checked_at: null,
  };
}

async function runWorkerPool(items, worker, concurrency) {
  const results = new Array(items.length);
  let index = 0;

  async function runner() {
    while (index < items.length) {
      const currentIndex = index;
      index += 1;
      results[currentIndex] = await worker(items[currentIndex], currentIndex);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => runner());
  await Promise.all(workers);
  return results;
}

function summarize(dataBefore, dataAfter, backfillResults) {
  const total_records = dataAfter.length;
  const total_with_story_url = dataAfter.filter((row) => normalizeString(row.story_url)).length;
  const total_story_filled_before = dataBefore.filter(
    (row) => normalizeString(row.story_url) && normalizeString(row.story_text)
  ).length;
  const total_story_filled_after = dataAfter.filter(
    (row) => normalizeString(row.story_url) && normalizeString(row.story_text)
  ).length;

  const backfill_success_count = backfillResults.filter((result) => result.success).length;
  const backfill_failed_count = backfillResults.filter((result) => !result.success).length;
  const resolved_by_fallback_count = backfillResults.filter(
    (result) => result.success && result.story_status === 'resolved_by_fallback'
  ).length;
  const playwright_success_count = backfillResults.filter(
    (result) => result.success && result.fetch_method === 'playwright'
  ).length;
  const alternate_source_success_count = 0;
  const final_success_rate_percent = total_with_story_url
    ? Number(((total_story_filled_after / total_with_story_url) * 100).toFixed(2))
    : 0;

  const sample_failed_urls = backfillResults
    .filter((result) => !result.success)
    .slice(0, 10)
    .map((result) => ({
      story_url: result.requested_story_url,
      story_error_message: result.error,
    }));

  return {
    total_records,
    total_with_story_url,
    total_story_filled_before,
    total_story_filled_after,
    backfill_success_count,
    backfill_failed_count,
    resolved_by_fallback_count,
    playwright_success_count,
    alternate_source_success_count,
    final_success_rate_percent,
    sample_failed_urls,
  };
}

async function saveOutputs(records, summary) {
  const orderedColumns = [
    'chapter_number',
    'chapter_title',
    'chapter_slug',
    'chapter_url',
    'verse_number',
    'verse_label',
    'verse_text',
    'story_title',
    'story_slug',
    'story_url',
    'story_text',
    'story_status',
    'story_error_message',
    'story_source_url',
    'story_source_name',
    'story_fetch_method',
    'story_last_checked_at',
    'source_name',
    'source_url',
  ];

  await writeText(OUTPUTS.json, `${JSON.stringify(records, null, 2)}\n`);

  const csvLines = [
    orderedColumns.join(','),
    ...records.map((row) => orderedColumns.map((column) => csvEscape(row[column] ?? '')).join(',')),
  ];
  await writeText(OUTPUTS.csv, `${csvLines.join('\n')}\n`);

  const sqlLines = [
    '-- Generated by scripts/backfill-dhammapada-stories.js',
    'INSERT INTO dhammapada_entries (',
    `  ${orderedColumns.join(',\n  ')}`,
    ') VALUES',
    records
      .map((row) => `  (${orderedColumns.map((column) => sqlEscape(row[column])).join(', ')})`)
      .join(',\n'),
    ';',
    '',
  ];
  await writeText(OUTPUTS.sql, sqlLines.join('\n'));

  await writeText(OUTPUTS.log, `${logLines.join('\n')}\n`);
  await writeText(OUTPUTS.summary, `${JSON.stringify(summary, null, 2)}\n`);
}

async function main() {
  const original = await readDataset();
  const dataset = original.map(enrichExistingRecord);
  const targets = dataset.filter(
    (record) => normalizeString(record.story_url) && !normalizeString(record.story_text)
  );

  log('Backfill analysis completed', {
    total_records: dataset.length,
    empty_story_records: targets.length,
  });

  const fetcher = new StoryFetcher({
    logger: log,
  });

  const uniqueTargets = [];
  const seen = new Set();
  for (const target of targets) {
    const key = normalizeString(target.story_url);
    if (!seen.has(key)) {
      seen.add(key);
      uniqueTargets.push(target);
    }
  }

  log('Starting targeted backfill', {
    unique_story_urls: uniqueTargets.length,
    concurrency: CONCURRENCY,
  });

  const backfillResults = await runWorkerPool(
    uniqueTargets,
    async (record, index) => {
      log('Backfill attempt', {
        index: index + 1,
        total: uniqueTargets.length,
        story_url: record.story_url,
      });

      const result = await fetcher.backfill(record);
      return {
        requested_story_url: record.story_url,
        ...result,
      };
    },
    CONCURRENCY
  );

  const resultMap = new Map(
    backfillResults.map((result) => [normalizeString(result.requested_story_url), result])
  );
  const updated = dataset.map((record) => {
    const key = normalizeString(record.story_url);
    if (!key) {
      return {
        ...record,
        story_status: 'skipped_no_story_url',
        story_error_message: '',
        story_last_checked_at: nowIso(),
      };
    }

    if (normalizeString(record.story_text)) {
      return {
        ...record,
        story_status: 'success',
        story_error_message: '',
        story_source_url: record.story_source_url || record.story_url,
        story_source_name: record.story_source_name || STORY_SOURCE_NAME,
        story_fetch_method: record.story_fetch_method || 'existing',
        story_last_checked_at: nowIso(),
      };
    }

    const result = resultMap.get(key);
    if (!result) {
      return {
        ...record,
        story_status: 'failed',
        story_error_message: 'No backfill result found for this story URL',
        story_last_checked_at: nowIso(),
      };
    }

    if (!result.success) {
      return {
        ...record,
        story_status: 'failed',
        story_error_message: result.error,
        story_fetch_method: result.fetch_method || '',
        story_source_url: '',
        story_source_name: '',
        story_last_checked_at: nowIso(),
      };
    }

    return {
      ...record,
      story_title: result.story_title || record.story_title,
      story_slug: result.story_slug || record.story_slug,
      story_url: result.story_url || record.story_url,
      story_text: result.story_text || record.story_text,
      story_status: result.story_status,
      story_error_message: '',
      story_source_url: result.story_source_url || result.story_url || record.story_url,
      story_source_name: STORY_SOURCE_NAME,
      story_fetch_method: result.fetch_method,
      story_last_checked_at: nowIso(),
    };
  });

  const summary = summarize(original, updated, backfillResults);
  await saveOutputs(updated, summary);

  console.log('\nBackfill selesai.');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch(async (error) => {
  log('Fatal backfill error', {
    message: error.message,
    stack: error.stack,
  });
  await writeText(OUTPUTS.log, `${logLines.join('\n')}\n`);
  process.exitCode = 1;
});
