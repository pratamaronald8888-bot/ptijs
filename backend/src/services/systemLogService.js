const fs = require('fs');
const path = require('path');
const { env } = require('../config/env');
const { ensureDirectory } = require('../utils/uploadSecurity');

const APP_TIMEZONE = 'Asia/Bangkok';
const MAX_BOOTSTRAP_ENTRIES = 5000;
const LOG_DIRECTORY = env.systemLogDir || path.join(__dirname, '../../private/system-logs');

let writeQueue = Promise.resolve();

const isPersistenceEnabled = () => env.nodeEnv !== 'test';

const formatDateKey = (date = new Date()) => new Intl.DateTimeFormat('sv-SE', {
  timeZone: APP_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(date);

const getLogFilePath = (date = new Date()) => {
  ensureDirectory(LOG_DIRECTORY);
  return path.join(LOG_DIRECTORY, `system-${formatDateKey(date)}.jsonl`);
};

const appendEntry = (entry) => {
  if (!isPersistenceEnabled()) {
    return Promise.resolve();
  }

  const payload = {
    timestamp: new Date().toISOString(),
    ...entry,
  };

  writeQueue = writeQueue
    .then(() => fs.promises.appendFile(getLogFilePath(), `${JSON.stringify(payload)}\n`, 'utf8'))
    .catch(() => {});

  return writeQueue;
};

const parseLogLines = (rawContent) => rawContent
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => {
    try {
      return JSON.parse(line);
    } catch {
      return null;
    }
  })
  .filter(Boolean);

const readRecentEntriesSync = ({ days = 7, limit = MAX_BOOTSTRAP_ENTRIES } = {}) => {
  if (!isPersistenceEnabled()) {
    return [];
  }

  ensureDirectory(LOG_DIRECTORY);
  const entries = [];
  const today = new Date();

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const targetDate = new Date(today);
    targetDate.setDate(today.getDate() - offset);
    const filePath = getLogFilePath(targetDate);

    if (!fs.existsSync(filePath)) {
      continue;
    }

    try {
      entries.push(...parseLogLines(fs.readFileSync(filePath, 'utf8')));
    } catch {
      // Best effort read only.
    }
  }

  return entries.slice(-limit);
};

module.exports = {
  appendEntry,
  formatDateKey,
  getLogFilePath,
  logDirectory: LOG_DIRECTORY,
  readRecentEntriesSync,
};
