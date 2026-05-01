import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const INPUT_JSON_PATH = path.resolve(ROOT_DIR, 'output/dhammapada.backfilled.json');
const OUTPUT_JSON_PATH = path.resolve(ROOT_DIR, 'output/dhammapada.normalized.json');
const OUTPUT_SQL_PATH = path.resolve(ROOT_DIR, 'output/dhammapada.normalized.sql');

const CHAPTERS = [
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

const CANONICAL_BY_PREFIX = new Map(
  CHAPTERS.map(([chapterNumber, chapterTitle]) => [extractTitlePrefix(chapterTitle), { chapterNumber, chapterTitle }])
);

function extractTitlePrefix(title) {
  return String(title || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .split(' - ')[0]
    .trim();
}

function sqlEscape(value) {
  if (value === null || typeof value === 'undefined') {
    return 'NULL';
  }

  return `'${String(value)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "''")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')}'`;
}

function assertInputExists() {
  if (!fs.existsSync(INPUT_JSON_PATH)) {
    throw new Error(`Input dataset tidak ditemukan: ${INPUT_JSON_PATH}`);
  }
}

function readInputData() {
  assertInputExists();
  const parsed = JSON.parse(fs.readFileSync(INPUT_JSON_PATH, 'utf8'));
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('Dataset input kosong atau format tidak valid.');
  }
  return parsed;
}

function normalizeRecord(record) {
  const prefix = extractTitlePrefix(record.chapter_title);
  const canonical = CANONICAL_BY_PREFIX.get(prefix);

  if (!canonical) {
    throw new Error(`Chapter title tidak dikenali untuk normalisasi: "${record.chapter_title}"`);
  }

  return {
    ...record,
    chapter_number: canonical.chapterNumber,
    chapter_title: canonical.chapterTitle,
  };
}

function validateNormalizedData(data) {
  const titleByNumber = new Map();
  const numberByTitle = new Map();
  const duplicateVerseKeys = new Map();

  for (const item of data) {
    const chapterNumber = Number(item.chapter_number);
    const chapterTitle = String(item.chapter_title || '').trim();
    const verseNumber = Number(item.verse_number);

    if (!titleByNumber.has(chapterNumber)) {
      titleByNumber.set(chapterNumber, chapterTitle);
    } else if (titleByNumber.get(chapterNumber) !== chapterTitle) {
      throw new Error(
        `Konflik validasi: chapter_number ${chapterNumber} punya dua title berbeda: "${titleByNumber.get(chapterNumber)}" dan "${chapterTitle}".`
      );
    }

    if (!numberByTitle.has(chapterTitle)) {
      numberByTitle.set(chapterTitle, chapterNumber);
    } else if (numberByTitle.get(chapterTitle) !== chapterNumber) {
      throw new Error(
        `Konflik validasi: chapter_title "${chapterTitle}" punya dua number berbeda: ${numberByTitle.get(chapterTitle)} dan ${chapterNumber}.`
      );
    }

    const duplicateKey = `${chapterNumber}:${verseNumber}`;
    if (!duplicateVerseKeys.has(duplicateKey)) {
      duplicateVerseKeys.set(duplicateKey, []);
    }
    duplicateVerseKeys.get(duplicateKey).push({
      chapter_title: chapterTitle,
      verse_label: item.verse_label,
      story_title: item.story_title,
    });
  }

  const duplicateEntries = [...duplicateVerseKeys.entries()].filter(([, entries]) => entries.length > 1);
  if (duplicateEntries.length > 0) {
    const sample = duplicateEntries
      .slice(0, 5)
      .map(([key, entries]) => `${key} => ${entries.map((entry) => `${entry.verse_label || '-'} / ${entry.story_title || '-'}`).join(' | ')}`)
      .join('; ');
    throw new Error(`Konflik validasi: masih ada duplicate chapter_number + verse_number setelah normalisasi. Sample: ${sample}`);
  }
}

function writeNormalizedJson(data) {
  fs.writeFileSync(OUTPUT_JSON_PATH, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function writeNormalizedSql(data) {
  const columns = [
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

  const values = data.map((record) => `(${columns.map((column) => sqlEscape(record[column])).join(', ')})`);
  const sql = [
    'INSERT INTO dhammapada_entries (',
    `  ${columns.join(',\n  ')}`,
    ') VALUES',
    `${values.join(',\n')};`,
    '',
  ].join('\n');

  fs.writeFileSync(OUTPUT_SQL_PATH, sql, 'utf8');
}

function main() {
  const sourceData = readInputData();
  const normalizedData = sourceData.map(normalizeRecord);
  validateNormalizedData(normalizedData);
  writeNormalizedJson(normalizedData);
  writeNormalizedSql(normalizedData);

  const chapterNumbers = [...new Set(normalizedData.map((item) => Number(item.chapter_number)))].sort((a, b) => a - b);

  console.log(JSON.stringify({
    ok: true,
    input: INPUT_JSON_PATH,
    output_json: OUTPUT_JSON_PATH,
    output_sql: OUTPUT_SQL_PATH,
    total_records: normalizedData.length,
    total_chapters: chapterNumbers.length,
    chapter_numbers: chapterNumbers,
  }, null, 2));
}

main();
