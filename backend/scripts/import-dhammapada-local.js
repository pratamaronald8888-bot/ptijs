const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { env } = require('../src/config/env');

const DEFAULT_NORMALIZED_JSON_PATH = path.resolve(__dirname, '../../output/dhammapada.normalized.json');
const DEFAULT_BACKFILLED_JSON_PATH = path.resolve(__dirname, '../../output/dhammapada.backfilled.json');
const MIGRATION_SQL_PATH = path.resolve(__dirname, '../../docker/mysql/init/09-ptijs-dhammapada-schema.sql');

const ALLOWED_LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);
const ALLOWED_LOCAL_PORTS = new Set([3306, 3307]);
const ALLOWED_STATUSES = new Set(['success', 'failed', 'resolved_by_fallback', 'redirected', 'skipped_no_story_url']);
const ALLOWED_FETCH_METHODS = new Set(['existing', 'axios', 'fallback_slug', 'search', 'playwright', 'alternate_source']);
const EXPECTED_TOTAL_VERSES = 423;
const CANONICAL_CHAPTERS = [
  [1, 'YAMAKA VAGGA - Syair berpasangan'],
  [2, 'APPAMADA VAGGA - Kewaspadaan'],
  [3, 'CITTA VAGGA - Pikiran'],
  [4, 'PUPPHA VAGGA - Bunga bunga'],
  [5, 'BALA VAGGA - Orang bodoh'],
  [6, 'PANDITA VAGGA - Orang bijaksana'],
  [7, 'ARAHANTA VAGGA - Arahat'],
  [8, 'SAHASSA VAGGA - Ribuan'],
  [9, 'PAPA VAGGA - Kejahatan'],
  [10, 'DANDA VAGGA - Hukuman'],
  [11, 'JARA VAGGA - Usia tua'],
  [12, 'ATTA VAGGA - Diri sendiri'],
  [13, 'LOKA VAGGA - Dunia'],
  [14, 'BUDDHA VAGGA - Buddha'],
  [15, 'SUKHA VAGGA - Kebahagiaan'],
  [16, 'PIYA VAGGA - Kecintaan'],
  [17, 'KODHA VAGGA - Kemarahan'],
  [18, 'MALA VAGGA - Noda noda'],
  [19, 'DHAMMATTHA VAGGA - Orang adil'],
  [20, 'MAGGA VAGGA - Jalan'],
  [21, 'PAKINNAKA VAGGA - Bunga rampai'],
  [22, 'NIRAYA VAGGA - Neraka'],
  [23, 'NAGA VAGGA - Gajah'],
  [24, 'TANHA VAGGA - Nafsu keinginan'],
  [25, 'BHIKKHU VAGGA - Bhikkhu'],
  [26, 'BRAHMANA VAGGA - Brahmana'],
];

const isBlank = (value) => typeof value !== 'string' || value.trim() === '';

const toNullableString = (value) => {
  if (value === null || typeof value === 'undefined') {
    return null;
  }

  const normalized = String(value).trim();
  return normalized === '' ? null : normalized;
};

const toMySqlDateTime = (value) => {
  if (value === null || typeof value === 'undefined' || value === '') {
    return null;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const pad = (input) => String(input).padStart(2, '0');
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())} ${pad(parsed.getHours())}:${pad(parsed.getMinutes())}:${pad(parsed.getSeconds())}`;
};

const assertSafeLocalImportTarget = () => {
  if (env.nodeEnv === 'production') {
    throw new Error('Import diblokir: NODE_ENV=production. Gunakan environment testing/local.');
  }

  if (!ALLOWED_LOCAL_HOSTS.has(env.db.host) || !ALLOWED_LOCAL_PORTS.has(Number(env.db.port))) {
    throw new Error(`Import diblokir: target database bukan lokal/testing (${env.db.host}:${env.db.port}).`);
  }
};

const resolveDatasetPath = () => {
  const cliArg = process.argv[2] ? path.resolve(process.cwd(), process.argv[2]) : null;
  const envPath = process.env.DHAMMAPADA_DATASET_PATH ? path.resolve(process.cwd(), process.env.DHAMMAPADA_DATASET_PATH) : null;
  if (cliArg) return cliArg;
  if (envPath) return envPath;
  if (fs.existsSync(DEFAULT_NORMALIZED_JSON_PATH)) return DEFAULT_NORMALIZED_JSON_PATH;
  return DEFAULT_BACKFILLED_JSON_PATH;
};

const shouldReplaceExisting = () => process.argv.includes('--replace');

const loadDataset = () => {
  const datasetPath = resolveDatasetPath();
  if (!fs.existsSync(datasetPath)) {
    throw new Error(`Dataset tidak ditemukan: ${datasetPath}`);
  }

  const parsed = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('Dataset Dhammapada kosong atau format tidak valid.');
  }

  return {
    datasetPath,
    parsed,
  };
};

const applyMigration = async (connection) => {
  if (!fs.existsSync(MIGRATION_SQL_PATH)) {
    throw new Error(`File migrasi tidak ditemukan: ${MIGRATION_SQL_PATH}`);
  }

  const sql = fs.readFileSync(MIGRATION_SQL_PATH, 'utf8').trim();
  if (!sql) {
    throw new Error('File migrasi kosong.');
  }

  await connection.query('SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci');
  await connection.query(sql);
};

const normalizeRecord = (record) => ({
  chapter_number: Number(record.chapter_number),
  chapter_title: String(record.chapter_title || '').trim(),
  chapter_slug: String(record.chapter_slug || '').trim(),
  chapter_url: String(record.chapter_url || '').trim(),
  source_name: toNullableString(record.source_name) || 'Samaggi Phala',
  source_url: toNullableString(record.source_url),
  verse_number: Number(record.verse_number),
  verse_label: toNullableString(record.verse_label),
  verse_text: String(record.verse_text || '').trim(),
  story_title: toNullableString(record.story_title),
  story_slug: toNullableString(record.story_slug),
  story_url: toNullableString(record.story_url),
  story_text: toNullableString(record.story_text),
  story_status: ALLOWED_STATUSES.has(record.story_status) ? record.story_status : (isBlank(record.story_url) ? 'skipped_no_story_url' : 'failed'),
  story_error_message: toNullableString(record.story_error_message),
  story_source_url: toNullableString(record.story_source_url),
  story_source_name: toNullableString(record.story_source_name),
  story_fetch_method: ALLOWED_FETCH_METHODS.has(record.story_fetch_method) ? record.story_fetch_method : null,
  story_last_checked_at: toMySqlDateTime(record.story_last_checked_at),
});

const validateRecord = (record, index) => {
  if (!Number.isInteger(record.chapter_number) || record.chapter_number <= 0) {
    throw new Error(`Record #${index + 1} memiliki chapter_number tidak valid.`);
  }

  if (!record.chapter_title || !record.chapter_slug || !record.chapter_url) {
    throw new Error(`Record #${index + 1} kehilangan metadata chapter penting.`);
  }

  if (!Number.isInteger(record.verse_number) || record.verse_number <= 0) {
    throw new Error(`Record #${index + 1} memiliki verse_number tidak valid.`);
  }

  if (!record.verse_text) {
    throw new Error(`Record #${index + 1} memiliki verse_text kosong.`);
  }
};

const validateDataset = (dataset) => {
  const chapterTitleByNumber = new Map();
  const chapterNumberByTitle = new Map();
  const verseKeyCounts = new Map();

  for (let index = 0; index < dataset.length; index += 1) {
    const record = dataset[index];
    validateRecord(record, index);

    const chapterNumber = Number(record.chapter_number);
    const chapterTitle = String(record.chapter_title || '').trim();
    const verseKey = `${chapterNumber}:${record.verse_number}`;

    if (!chapterTitleByNumber.has(chapterNumber)) {
      chapterTitleByNumber.set(chapterNumber, chapterTitle);
    } else if (chapterTitleByNumber.get(chapterNumber) !== chapterTitle) {
      throw new Error(
        `Dataset conflict: chapter_number ${chapterNumber} memiliki dua chapter_title berbeda (${chapterTitleByNumber.get(chapterNumber)} vs ${chapterTitle}).`
      );
    }

    if (!chapterNumberByTitle.has(chapterTitle)) {
      chapterNumberByTitle.set(chapterTitle, chapterNumber);
    } else if (chapterNumberByTitle.get(chapterTitle) !== chapterNumber) {
      throw new Error(
        `Dataset conflict: chapter_title "${chapterTitle}" memiliki dua chapter_number berbeda (${chapterNumberByTitle.get(chapterTitle)} vs ${chapterNumber}).`
      );
    }

    verseKeyCounts.set(verseKey, (verseKeyCounts.get(verseKey) || 0) + 1);
  }

  const duplicateVerseKeys = [...verseKeyCounts.entries()].filter(([, count]) => count > 1);
  if (duplicateVerseKeys.length > 0) {
    throw new Error(`Dataset conflict: ditemukan duplicate chapter_number + verse_number. Sample: ${duplicateVerseKeys.slice(0, 5).map(([key]) => key).join(', ')}`);
  }

  if (dataset.length !== EXPECTED_TOTAL_VERSES) {
    throw new Error(`Dataset tidak valid: total verse ${dataset.length}, seharusnya ${EXPECTED_TOTAL_VERSES}.`);
  }

  const canonicalMap = new Map(CANONICAL_CHAPTERS);
  const importedChapters = [...chapterTitleByNumber.entries()].sort((a, b) => a[0] - b[0]);
  const missingCanonical = CANONICAL_CHAPTERS
    .filter(([chapterNumber]) => !chapterTitleByNumber.has(chapterNumber))
    .map(([chapterNumber, chapterTitle]) => ({ chapter_number: chapterNumber, chapter_title: chapterTitle }));
  const unexpectedChapters = importedChapters
    .filter(([chapterNumber, chapterTitle]) => canonicalMap.get(chapterNumber) !== chapterTitle)
    .map(([chapterNumber, chapterTitle]) => ({
      chapter_number: chapterNumber,
      chapter_title: chapterTitle,
      expected_title: canonicalMap.get(chapterNumber) || null,
    }));

  const warnings = [];
  if (importedChapters.length !== CANONICAL_CHAPTERS.length || missingCanonical.length > 0 || unexpectedChapters.length > 0) {
    warnings.push({
      type: 'canonical_chapter_mismatch',
      expected_total_chapters: CANONICAL_CHAPTERS.length,
      actual_total_chapters: importedChapters.length,
      chapters: importedChapters.map(([chapter_number, chapter_title]) => ({ chapter_number, chapter_title })),
      missing_canonical_chapters: missingCanonical,
      unexpected_or_mismatched_chapters: unexpectedChapters,
    });
  }

  return {
    warnings,
    chapterEntries: importedChapters.map(([chapter_number, chapter_title]) => ({ chapter_number, chapter_title })),
  };
};

const upsertChapter = async (connection, chapter) => {
  await connection.execute(
    `INSERT INTO dhammapada_chapters (
      chapter_number,
      chapter_slug,
      chapter_title,
      chapter_url,
      source_name,
      source_url
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      chapter_slug = VALUES(chapter_slug),
      chapter_title = VALUES(chapter_title),
      chapter_url = VALUES(chapter_url),
      source_name = VALUES(source_name),
      source_url = VALUES(source_url),
      updated_at = CURRENT_TIMESTAMP`,
    [
      chapter.chapter_number,
      chapter.chapter_slug,
      chapter.chapter_title,
      chapter.chapter_url,
      chapter.source_name,
      chapter.source_url,
    ]
  );
};

const upsertVerse = async (connection, chapterId, record) => {
  await connection.execute(
    `INSERT INTO dhammapada_verses (
      chapter_id,
      verse_number,
      verse_label,
      verse_text,
      story_title,
      story_slug,
      story_url,
      story_text,
      story_status,
      story_error_message,
      story_source_url,
      story_source_name,
      story_fetch_method,
      story_last_checked_at,
      source_name,
      source_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      verse_label = VALUES(verse_label),
      verse_text = VALUES(verse_text),
      story_title = VALUES(story_title),
      story_slug = VALUES(story_slug),
      story_url = VALUES(story_url),
      story_text = VALUES(story_text),
      story_status = VALUES(story_status),
      story_error_message = VALUES(story_error_message),
      story_source_url = VALUES(story_source_url),
      story_source_name = VALUES(story_source_name),
      story_fetch_method = VALUES(story_fetch_method),
      story_last_checked_at = VALUES(story_last_checked_at),
      source_name = VALUES(source_name),
      source_url = VALUES(source_url),
      deleted_at = NULL,
      updated_at = CURRENT_TIMESTAMP`,
    [
      chapterId,
      record.verse_number,
      record.verse_label,
      record.verse_text,
      record.story_title,
      record.story_slug,
      record.story_url,
      record.story_text,
      record.story_status,
      record.story_error_message,
      record.story_source_url,
      record.story_source_name,
      record.story_fetch_method,
      record.story_last_checked_at,
      record.source_name,
      record.source_url,
    ]
  );
};

const replaceExistingDataset = async (connection) => {
  await connection.query('DELETE FROM dhammapada_verses');
  await connection.query('DELETE FROM dhammapada_chapters');
};

const main = async () => {
  assertSafeLocalImportTarget();

  const { datasetPath, parsed } = loadDataset();
  const dataset = parsed.map(normalizeRecord);
  const datasetValidation = validateDataset(dataset);

  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.name,
    multipleStatements: true,
    charset: 'utf8mb4',
  });

  try {
    await applyMigration(connection);
    await connection.beginTransaction();

    if (shouldReplaceExisting()) {
      await replaceExistingDataset(connection);
    }

    const uniqueChapters = new Map();
    for (const record of dataset) {
      uniqueChapters.set(record.chapter_number, {
        chapter_number: record.chapter_number,
        chapter_slug: record.chapter_slug,
        chapter_title: record.chapter_title,
        chapter_url: record.chapter_url,
        source_name: record.source_name,
        source_url: record.chapter_url,
      });
    }

    for (const chapter of uniqueChapters.values()) {
      await upsertChapter(connection, chapter);
    }

    const [chapterRows] = await connection.query(
      'SELECT id, chapter_number FROM dhammapada_chapters WHERE chapter_number IN (?)',
      [[...uniqueChapters.keys()]]
    );

    const chapterIdByNumber = new Map(chapterRows.map((row) => [Number(row.chapter_number), Number(row.id)]));

    for (const record of dataset) {
      const chapterId = chapterIdByNumber.get(record.chapter_number);
      if (!chapterId) {
        throw new Error(`chapter_id tidak ditemukan untuk chapter_number ${record.chapter_number}.`);
      }

      await upsertVerse(connection, chapterId, record);
    }

    await connection.commit();

    const storySuccessStatuses = ['success', 'resolved_by_fallback', 'redirected'];
    const importedStorySuccessCount = dataset.filter((record) => storySuccessStatuses.includes(record.story_status)).length;
    const importedStoryFailedCount = dataset.filter((record) => record.story_status === 'failed').length;

    console.log(JSON.stringify({
      ok: true,
      dataset_path: datasetPath,
      replace_existing: shouldReplaceExisting(),
      database: env.db.name,
      host: env.db.host,
      port: env.db.port,
      total_records: dataset.length,
      total_chapters: uniqueChapters.size,
      chapter_catalog: datasetValidation.chapterEntries,
      imported_story_success_count: importedStorySuccessCount,
      imported_story_failed_count: importedStoryFailedCount,
      warnings: datasetValidation.warnings,
    }, null, 2));
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
};

main().catch((error) => {
  console.error(JSON.stringify({
    ok: false,
    message: error.message,
  }, null, 2));
  process.exitCode = 1;
});
