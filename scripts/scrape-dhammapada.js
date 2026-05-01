import axios from 'axios';
import * as cheerio from 'cheerio';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'output');

const MAIN_URL = 'https://samaggi-phala.or.id/tipitaka/dhammapada/';
const SOURCE_NAME = 'Samaggi Phala';
const REQUEST_TIMEOUT_MS = 30000;
const MAX_RETRIES = 3;
const MIN_DELAY_MS = 500;
const MAX_DELAY_MS = 1000;

const OUTPUT_FILES = {
  json: path.join(OUTPUT_DIR, 'dhammapada.json'),
  csv: path.join(OUTPUT_DIR, 'dhammapada.csv'),
  sql: path.join(OUTPUT_DIR, 'dhammapada.sql'),
  errors: path.join(OUTPUT_DIR, 'errors.log'),
};

const client = axios.create({
  timeout: REQUEST_TIMEOUT_MS,
  maxRedirects: 5,
  responseType: 'text',
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
  },
});

let lastRequestTimestamp = 0;
const errors = [];

function randomDelay() {
  return Math.floor(Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS + 1)) + MIN_DELAY_MS;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cleanText(text = '') {
  return String(text)
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function cleanInlineText(text = '') {
  return cleanText(String(text).replace(/\n+/g, ' '));
}

function decodeHtml(html = '') {
  return cheerio.load(`<div>${html}</div>`).root().text();
}

function htmlToText(html = '', { preserveParagraphs = false } = {}) {
  const normalizedHtml = String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '</p>\n\n')
    .replace(/<\/div>/gi, '</div>\n')
    .replace(/<\/tr>/gi, '</tr>\n')
    .replace(/<\/li>/gi, '</li>\n');

  const $ = cheerio.load(`<div id="root">${normalizedHtml}</div>`);
  $('#root').find('script, style, noscript, iframe').remove();
  $('#root').find('span[id^="more-"]').remove();

  const text = $('#root').text();
  return preserveParagraphs ? cleanText(text) : cleanInlineText(text);
}

function normalizeUrl(url, baseUrl) {
  if (!url) {
    return '';
  }

  try {
    return new URL(url, baseUrl).toString();
  } catch {
    return String(url).trim();
  }
}

function getSlugFromUrl(url) {
  try {
    const pathname = new URL(url).pathname.replace(/\/+$/, '');
    const segments = pathname.split('/').filter(Boolean);
    return segments.at(-1) ?? '';
  } catch {
    return '';
  }
}

function parseRomanNumeral(input = '') {
  const roman = cleanInlineText(input).replace(/\.+$/, '').toUpperCase();
  const values = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  let previous = 0;

  for (let index = roman.length - 1; index >= 0; index -= 1) {
    const current = values[roman[index]] ?? 0;
    total += current < previous ? -current : current;
    previous = current;
  }

  return total || null;
}

function recordError(message, meta = {}) {
  const errorLine = `[${new Date().toISOString()}] ${message}${Object.keys(meta).length ? ` | ${JSON.stringify(meta)}` : ''}`;
  errors.push(errorLine);
  console.error(errorLine);
}

async function ensureOutputDir() {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
}

async function writeErrorsLog() {
  const content = errors.length ? `${errors.join('\n')}\n` : '';
  await fs.writeFile(OUTPUT_FILES.errors, content, 'utf8');
}

async function throttleRequest() {
  const now = Date.now();
  const elapsed = now - lastRequestTimestamp;
  const waitTime = elapsed >= MIN_DELAY_MS ? randomDelay() : randomDelay() + (MIN_DELAY_MS - elapsed);
  if (lastRequestTimestamp > 0) {
    await sleep(waitTime);
  }
  lastRequestTimestamp = Date.now();
}

async function fetchPage(url, options = {}) {
  const { suppressError = false } = options;
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      await throttleRequest();
      const response = await client.get(url);
      const finalUrl =
        response?.request?.res?.responseUrl ||
        response?.request?.path ||
        response?.config?.url ||
        url;

      return {
        html: response.data,
        url,
        finalUrl: normalizeUrl(finalUrl, url),
        status: response.status,
      };
    } catch (error) {
      lastError = error;
      if (attempt < MAX_RETRIES) {
        await sleep(400 * attempt);
      }
    }
  }

  const details =
    lastError?.response?.status
      ? `HTTP ${lastError.response.status}`
      : lastError?.code || lastError?.message || 'Unknown fetch error';

  if (!suppressError) {
    recordError('Failed to fetch page after max retries', { url, details });
  }
  return null;
}

function parseChapterLinks(html) {
  const $ = cheerio.load(html);
  const rows = $('section.bSe article .awr table tr.isi, section.bSe article .awr tr.isi');
  const chapters = [];
  const seen = new Set();

  rows.each((_, row) => {
    const cells = $(row).find('td');
    if (cells.length < 4) {
      return;
    }

    const rawNumber = cleanInlineText($(cells[0]).text());
    const chapterNumber = parseRomanNumeral(rawNumber);
    const primaryLink = $(row).find('a[href*="/tipitaka/"]').first();
    const chapterUrl = normalizeUrl(primaryLink.attr('href'), MAIN_URL);
    const chapterSlug = getSlugFromUrl(chapterUrl);
    const chapterName = cleanInlineText($(cells[1]).text());
    const chapterSubtitle = cleanInlineText($(cells[3]).text());
    const chapterTitle = cleanInlineText(
      [chapterName, chapterSubtitle].filter(Boolean).join(' - ')
    );

    if (!chapterUrl || !chapterSlug || seen.has(chapterSlug)) {
      return;
    }

    seen.add(chapterSlug);
    chapters.push({
      chapter_number: chapterNumber,
      chapter_title: chapterTitle || chapterName || cleanInlineText(primaryLink.attr('title')),
      chapter_slug: chapterSlug,
      chapter_url: chapterUrl,
    });
  });

  if (chapters.length === 0) {
    $('section.bSe article .awr a[href*="/tipitaka/"]').each((_, anchor) => {
      const href = normalizeUrl($(anchor).attr('href'), MAIN_URL);
      const slug = getSlugFromUrl(href);
      const text = cleanInlineText($(anchor).text());
      if (!href || !slug || seen.has(slug) || !/vagga/.test(slug)) {
        return;
      }

      seen.add(slug);
      chapters.push({
        chapter_number: null,
        chapter_title: text,
        chapter_slug: slug,
        chapter_url: href,
      });
    });
  }

  return chapters;
}

function parseVerseNumberLabel(rawCellText) {
  const cleaned = cleanText(rawCellText);
  const numberMatch = cleaned.match(/^\s*(\d+)\s*\./);
  const labelMatch = cleaned.match(/\(([^)]+)\)/);

  return {
    verse_number: numberMatch ? Number.parseInt(numberMatch[1], 10) : null,
    verse_label: labelMatch ? `(${cleanInlineText(labelMatch[1])})` : '',
  };
}

function parseVersesFromChapter(html, chapter) {
  const $ = cheerio.load(html);
  const chapterTitleFromPage = cleanInlineText(
    $('section.bSe article .awr h3, section.bSe article .awr h1').first().text()
  );
  const rows = $('section.bSe article .awr table tr');
  const verses = [];

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const cells = $(row).find('td');
    if (cells.length < 2) {
      continue;
    }

    const firstCellText = cleanText($(cells[0]).text());
    if (!/^\d+\s*\./.test(firstCellText)) {
      continue;
    }

    const { verse_number, verse_label } = parseVerseNumberLabel(firstCellText);
    const verseText = htmlToText($(cells[1]).html() || '');
    let storyUrl = '';

    const nextRow = rows[index + 1];
    if (nextRow) {
      const storyAnchor = $(nextRow).find('a[href*="/tipitaka/"]').first();
      storyUrl = normalizeUrl(storyAnchor.attr('href'), chapter.chapter_url);
      if (storyUrl) {
        index += 1;
      }
    }

    verses.push({
      chapter_number: chapter.chapter_number,
      chapter_title: chapter.chapter_title || chapterTitleFromPage,
      chapter_slug: chapter.chapter_slug,
      chapter_url: chapter.chapter_url,
      verse_number,
      verse_label,
      verse_text: verseText,
      story_url: storyUrl,
    });
  }

  return verses;
}

function parseStoryPage(html, storyUrl) {
  const $ = cheerio.load(html);
  const canonicalUrl = normalizeUrl(
    $('link[rel="canonical"]').attr('href') || storyUrl,
    storyUrl
  );
  const storyTitle = cleanInlineText(
    $('section.bSe article .awr h3, section.bSe article .awr h1, article h1.entry-title')
      .first()
      .text()
  );

  const articleBody = $('section.bSe article .awr').first().clone();
  articleBody.find('script, style, noscript, .ssf, footer, .clear, span[id^="more-"]').remove();
  articleBody.find('h1, h2, h3').first().remove();

  const paragraphs = [];

  articleBody.children().each((_, element) => {
    const tagName = element.tagName?.toLowerCase();
    if (tagName === 'p') {
      const text = htmlToText($.html(element), { preserveParagraphs: true });
      if (text) {
        paragraphs.push(text);
      }
      return;
    }

    if (tagName === 'table' || tagName === 'div') {
      $(element)
        .find('p')
        .each((__, paragraph) => {
          const text = htmlToText($.html(paragraph), { preserveParagraphs: true });
          if (text) {
            paragraphs.push(text);
          }
        });
    }
  });

  const storyText = cleanText(paragraphs.join('\n\n'));

  return {
    story_title: storyTitle,
    story_slug: getSlugFromUrl(canonicalUrl),
    story_url: canonicalUrl,
    story_text: storyText,
  };
}

function slugToSearchQuery(storyUrl) {
  const slug = getSlugFromUrl(storyUrl);
  if (!slug) {
    return '';
  }

  return slug
    .replace(/-\d+$/g, '')
    .replace(/-/g, ' ')
    .trim();
}

function normalizeComparableText(value = '') {
  return cleanInlineText(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseSearchResultLinks(html, baseUrl) {
  const $ = cheerio.load(html);
  const candidates = [];
  const seen = new Set();

  $('article .awr h2.entry-title a[href*="/tipitaka/"], article .awr a[href*="/tipitaka/"]')
    .each((_, anchor) => {
      const href = normalizeUrl($(anchor).attr('href'), baseUrl);
      const text = cleanInlineText($(anchor).text());
      const slug = getSlugFromUrl(href);

      if (!href || !slug || seen.has(href) || /#comments$/.test(href)) {
        return;
      }

      seen.add(href);
      candidates.push({
        href,
        slug,
        text,
      });
    });

  return candidates;
}

async function resolveBrokenStoryUrl(storyUrl) {
  const query = slugToSearchQuery(storyUrl);
  if (!query) {
    return null;
  }

  const searchUrl = `https://samaggi-phala.or.id/?s=${encodeURIComponent(query)}`;
  const searchPage = await fetchPage(searchUrl, { suppressError: true });
  if (!searchPage) {
    return null;
  }

  const requestedSlugBase = getSlugFromUrl(storyUrl).replace(/-\d+$/g, '');
  const queryComparable = normalizeComparableText(query);
  const candidates = parseSearchResultLinks(searchPage.html, searchUrl);

  const bestCandidate = candidates
    .map((candidate) => {
      let score = 0;
      const candidateSlugBase = candidate.slug.replace(/-\d+$/g, '');
      const candidateComparable = normalizeComparableText(candidate.text || candidate.slug);

      if (candidateSlugBase === requestedSlugBase) {
        score += 10;
      }
      if (candidate.slug.startsWith(requestedSlugBase)) {
        score += 5;
      }
      if (candidateComparable === queryComparable) {
        score += 4;
      }
      if (candidateComparable.includes(queryComparable)) {
        score += 2;
      }

      return { ...candidate, score };
    })
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return left.href.length - right.href.length;
    })[0];

  if (!bestCandidate || bestCandidate.score < 4) {
    return null;
  }

  return bestCandidate.href;
}

async function fetchStoryPageWithFallback(storyUrl) {
  const directPage = await fetchPage(storyUrl, { suppressError: true });
  if (directPage) {
    return directPage;
  }

  const resolvedUrl = await resolveBrokenStoryUrl(storyUrl);
  if (resolvedUrl && resolvedUrl !== storyUrl) {
    console.log(`    Resolved broken story URL via search: ${storyUrl} -> ${resolvedUrl}`);
    const resolvedPage = await fetchPage(resolvedUrl, { suppressError: true });
    if (resolvedPage) {
      return resolvedPage;
    }
  }

  recordError('Failed to fetch page after max retries', {
    url: storyUrl,
    details: 'Original story URL failed and no valid fallback page was found',
  });
  return null;
}

function escapeCsv(value) {
  const text = String(value ?? '');
  return `"${text.replace(/"/g, '""')}"`;
}

async function saveToCSV(data) {
  const headers = [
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
    'source_name',
    'source_url',
  ];

  const lines = [
    headers.join(','),
    ...data.map((row) => headers.map((header) => escapeCsv(row[header] ?? '')).join(',')),
  ];

  await fs.writeFile(OUTPUT_FILES.csv, `${lines.join('\n')}\n`, 'utf8');
}

async function saveToJSON(data) {
  await fs.writeFile(OUTPUT_FILES.json, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function escapeSqlValue(value) {
  if (value === null || value === undefined) {
    return 'NULL';
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }

  return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
}

async function saveToSQL(data) {
  const columns = [
    'chapter_number',
    'chapter_slug',
    'chapter_title',
    'verse_number',
    'verse_label',
    'verse_text',
    'story_title',
    'story_slug',
    'story_url',
    'story_text',
    'source_name',
    'source_url',
  ];

  const lines = [
    '-- Generated by scripts/scrape-dhammapada.js',
    'INSERT INTO dhammapada_entries (',
    `  ${columns.join(',\n  ')}`,
    ') VALUES',
    data
      .map((row) => {
        const values = columns.map((column) => escapeSqlValue(row[column] ?? null));
        return `  (${values.join(', ')})`;
      })
      .join(',\n'),
    ';',
    '',
  ];

  await fs.writeFile(OUTPUT_FILES.sql, lines.join('\n'), 'utf8');
}

function dedupeRecords(records) {
  const seen = new Set();
  return records.filter((record) => {
    const key = `${record.chapter_slug}::${record.verse_number}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function validateDataset(chapters, records) {
  const chapterVerseCounts = new Map();
  let successfulStories = 0;

  for (const record of records) {
    chapterVerseCounts.set(
      record.chapter_slug,
      (chapterVerseCounts.get(record.chapter_slug) || 0) + 1
    );

    if (record.story_text) {
      successfulStories += 1;
    }

    if (!record.verse_text) {
      recordError('Verse text is empty', {
        chapter_slug: record.chapter_slug,
        verse_number: record.verse_number,
        chapter_url: record.chapter_url,
      });
    }

    if (record.story_url && !record.story_text) {
      recordError('Story URL exists but story text is empty', {
        story_url: record.story_url,
        chapter_slug: record.chapter_slug,
        verse_number: record.verse_number,
      });
    }
  }

  for (const chapter of chapters) {
    if (!chapterVerseCounts.has(chapter.chapter_slug)) {
      recordError('Chapter has no verses', {
        chapter_slug: chapter.chapter_slug,
        chapter_url: chapter.chapter_url,
      });
    }
  }

  return {
    total_chapter: chapters.length,
    total_verse: records.length,
    total_story_berhasil: successfulStories,
    total_error: errors.length,
    total_record_final: records.length,
  };
}

async function main() {
  await ensureOutputDir();
  await writeErrorsLog();

  console.log(`Fetching main page: ${MAIN_URL}`);
  const mainPage = await fetchPage(MAIN_URL);
  if (!mainPage) {
    throw new Error('Unable to fetch the Dhammapada main page.');
  }

  const chapters = parseChapterLinks(mainPage.html);
  if (chapters.length === 0) {
    throw new Error('No chapter links were found on the main page.');
  }

  console.log(`Found ${chapters.length} chapters.`);

  const storyCache = new Map();
  const allRecords = [];

  for (const [chapterIndex, chapter] of chapters.entries()) {
    console.log(
      `Processing chapter ${chapterIndex + 1}/${chapters.length}: ${chapter.chapter_title} (${chapter.chapter_url})`
    );

    const chapterPage = await fetchPage(chapter.chapter_url);
    if (!chapterPage) {
      continue;
    }

    const verses = parseVersesFromChapter(chapterPage.html, chapter);
    if (verses.length === 0) {
      recordError('No verses parsed from chapter page', {
        chapter_slug: chapter.chapter_slug,
        chapter_url: chapter.chapter_url,
      });
      continue;
    }

    for (const verse of verses) {
      let story = {
        story_title: '',
        story_slug: '',
        story_url: verse.story_url,
        story_text: '',
      };

      if (verse.story_url) {
        if (!storyCache.has(verse.story_url)) {
          console.log(`  Fetching story: ${verse.story_url}`);
          const storyPage = await fetchStoryPageWithFallback(verse.story_url);
          if (storyPage) {
            storyCache.set(verse.story_url, parseStoryPage(storyPage.html, storyPage.finalUrl));
          } else {
            storyCache.set(verse.story_url, story);
          }
        }

        story = storyCache.get(verse.story_url) || story;
      }

      allRecords.push({
        chapter_number: verse.chapter_number,
        chapter_title: verse.chapter_title,
        chapter_slug: verse.chapter_slug,
        chapter_url: verse.chapter_url,
        verse_number: verse.verse_number,
        verse_label: verse.verse_label,
        verse_text: verse.verse_text,
        story_title: story.story_title,
        story_slug: story.story_slug,
        story_url: story.story_url || verse.story_url,
        story_text: story.story_text,
        source_name: SOURCE_NAME,
        source_url: story.story_url || verse.chapter_url,
      });
    }
  }

  const records = dedupeRecords(allRecords).sort((a, b) => {
    if ((a.chapter_number ?? Number.MAX_SAFE_INTEGER) !== (b.chapter_number ?? Number.MAX_SAFE_INTEGER)) {
      return (a.chapter_number ?? Number.MAX_SAFE_INTEGER) - (b.chapter_number ?? Number.MAX_SAFE_INTEGER);
    }

    return (a.verse_number ?? Number.MAX_SAFE_INTEGER) - (b.verse_number ?? Number.MAX_SAFE_INTEGER);
  });

  const summary = validateDataset(chapters, records);

  await saveToJSON(records);
  await saveToCSV(records);
  await saveToSQL(records);
  await writeErrorsLog();

  console.log('\nScraping selesai.');
  console.log(`total chapter: ${summary.total_chapter}`);
  console.log(`total verse: ${summary.total_verse}`);
  console.log(`total story berhasil: ${summary.total_story_berhasil}`);
  console.log(`total error: ${summary.total_error}`);
  console.log(`total record final: ${summary.total_record_final}`);
  console.log(`JSON: ${OUTPUT_FILES.json}`);
  console.log(`CSV: ${OUTPUT_FILES.csv}`);
  console.log(`SQL: ${OUTPUT_FILES.sql}`);
  console.log(`Errors: ${OUTPUT_FILES.errors}`);
}

main().catch(async (error) => {
  recordError('Fatal scraper error', {
    message: error.message,
    stack: error.stack,
  });
  await ensureOutputDir();
  await writeErrorsLog();
  process.exitCode = 1;
});
