import * as cheerio from 'cheerio';

const INVALID_TEXT_PATTERNS = [
  /404/i,
  /not found/i,
  /access denied/i,
  /forbidden/i,
  /javascript required/i,
  /page not found/i,
  /error/i,
];

export function cleanText(text = '') {
  return String(text)
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function cleanInlineText(text = '') {
  return cleanText(String(text).replace(/\n+/g, ' '));
}

export function getSlugFromUrl(url = '') {
  try {
    const pathname = new URL(url).pathname.replace(/\/+$/, '');
    return pathname.split('/').filter(Boolean).at(-1) ?? '';
  } catch {
    return '';
  }
}

export function normalizeUrl(url = '', baseUrl = '') {
  if (!url) {
    return '';
  }

  const sanitized = String(url).replace(/([^:]\/)\/+/g, '$1').trim();

  try {
    return new URL(sanitized, baseUrl).toString();
  } catch {
    return sanitized;
  }
}

export function extractTextFromHtml(html = '', preserveParagraphs = false) {
  const preparedHtml = String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '</p>\n\n')
    .replace(/<\/div>/gi, '</div>\n');
  const $ = cheerio.load(`<div id="root">${preparedHtml}</div>`);

  $('#root').find('script, style, noscript, iframe, .ssf, footer, nav, aside').remove();
  $('#root').find('span[id^="more-"]').remove();

  const text = $('#root').text();
  return preserveParagraphs ? cleanText(text) : cleanInlineText(text);
}

export function isMeaningfulStoryText(text = '') {
  const cleaned = cleanText(text);
  if (cleaned.length < 280) {
    return false;
  }

  if (INVALID_TEXT_PATTERNS.some((pattern) => pattern.test(cleaned))) {
    return false;
  }

  return cleaned.split(/\n\s*\n/).filter(Boolean).length >= 2;
}

export function isValidStoryPage(html = '', url = '') {
  const lowerHtml = String(html).toLowerCase();
  if (!lowerHtml.includes('<html')) {
    return false;
  }

  if (INVALID_TEXT_PATTERNS.some((pattern) => pattern.test(lowerHtml))) {
    const hasArticle = /<article|class=["'][^"']*(entry|post|awr)/i.test(html);
    if (!hasArticle) {
      return false;
    }
  }

  if (/wp-die-message|nothing found|search results for/i.test(lowerHtml)) {
    return false;
  }

  if (!/samaggi-phala\.or\.id/i.test(url || lowerHtml)) {
    return false;
  }

  return true;
}

export function parseStoryPage(html = '', pageUrl = '') {
  const $ = cheerio.load(html);

  const titleSelectors = [
    'article h1',
    'article h2',
    'article h3',
    'main h1',
    '.entry-title',
    '.post-title',
    '.awr h1',
    '.awr h2',
    '.awr h3',
  ];

  let storyTitle = '';
  for (const selector of titleSelectors) {
    const candidate = cleanInlineText($(selector).first().text());
    if (candidate) {
      storyTitle = candidate;
      break;
    }
  }

  const paragraphSelectors = [
    'article p',
    'main article p',
    '.entry-content p',
    '.post-content p',
    '.td-post-content p',
    '.awr p',
  ];

  const paragraphs = [];
  const seen = new Set();

  for (const selector of paragraphSelectors) {
    $(selector).each((_, element) => {
      const text = extractTextFromHtml($.html(element), true);
      const normalized = cleanText(text);

      if (!normalized) {
        return;
      }

      if (normalized.length < 20) {
        return;
      }

      if (/baca selengkapnya|previous post|next post|copyright|artikel lain/i.test(normalized)) {
        return;
      }

      if (seen.has(normalized)) {
        return;
      }

      seen.add(normalized);
      paragraphs.push(normalized);
    });

    if (paragraphs.length >= 2) {
      break;
    }
  }

  const storyText = cleanText(paragraphs.join('\n\n'));
  const canonicalUrl = normalizeUrl(
    $('link[rel="canonical"]').attr('href') || pageUrl,
    pageUrl
  );

  return {
    story_title: storyTitle,
    story_text: storyText,
    story_url: canonicalUrl || normalizeUrl(pageUrl),
    story_slug: getSlugFromUrl(canonicalUrl || pageUrl),
    is_valid: isMeaningfulStoryText(storyText),
  };
}
