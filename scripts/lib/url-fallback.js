import { cleanInlineText, getSlugFromUrl, normalizeUrl } from './story-parser.js';

export function normalizeStoryUrl(url = '') {
  return normalizeUrl(url)
    .replace(/([^:]\/)\/+/g, '$1')
    .replace(/\s+/g, '-')
    .replace(/\/+$/, '/');
}

export function stripNumericSuffix(slug = '') {
  return String(slug).replace(/-\d+$/g, '');
}

export function slugToQuery(slug = '') {
  return cleanInlineText(stripNumericSuffix(slug).replace(/-/g, ' '));
}

export function generateSlugCandidates(storyUrl = '') {
  const normalized = normalizeStoryUrl(storyUrl);
  const url = new URL(normalized);
  const slug = getSlugFromUrl(normalized);
  const candidates = [];
  const seen = new Set();

  const pushCandidate = (candidateSlug, method) => {
    if (!candidateSlug) {
      return;
    }

    const candidateUrl = `${url.origin}${url.pathname.replace(/[^/]+\/?$/, `${candidateSlug}/`)}`;
    if (seen.has(candidateUrl)) {
      return;
    }

    seen.add(candidateUrl);
    candidates.push({
      url: candidateUrl,
      slug: candidateSlug,
      method,
    });
  };

  pushCandidate(slug, 'original');

  let current = slug;
  while (/-\d+$/.test(current)) {
    current = stripNumericSuffix(current);
    pushCandidate(current, 'fallback_slug');
  }

  return candidates;
}

export function buildSearchQueries(storyUrl = '', record = {}) {
  const slug = getSlugFromUrl(storyUrl);
  const queries = new Set();
  const slugQuery = slugToQuery(slug);

  if (slugQuery) {
    queries.add(slugQuery);
  }

  if (record.story_title) {
    queries.add(cleanInlineText(record.story_title));
  }

  if (record.chapter_title && record.verse_number) {
    queries.add(cleanInlineText(`${record.chapter_title} ${record.verse_number}`));
  }

  if (slug.includes('-thera-')) {
    queries.add(cleanInlineText(slug.replace(/-/g, ' ').replace(/\bthera\b.*$/i, ' thera')));
  }

  return [...queries].filter(Boolean);
}

export function scoreSearchCandidate(candidateUrl, candidateTitle, originalUrl) {
  const originalSlug = getSlugFromUrl(originalUrl);
  const originalBase = stripNumericSuffix(originalSlug);
  const candidateSlug = getSlugFromUrl(candidateUrl);
  const candidateBase = stripNumericSuffix(candidateSlug);
  const candidateTitleNormalized = cleanInlineText(candidateTitle).toLowerCase();
  const originalBaseNormalized = cleanInlineText(originalBase.replace(/-/g, ' ')).toLowerCase();

  let score = 0;

  if (candidateBase === originalBase) {
    score += 12;
  }

  if (candidateSlug.startsWith(originalBase)) {
    score += 4;
  }

  if (candidateTitleNormalized === originalBaseNormalized) {
    score += 3;
  }

  if (candidateTitleNormalized.includes(originalBaseNormalized)) {
    score += 2;
  }

  return score;
}
