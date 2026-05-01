import axios from 'axios';
import * as cheerio from 'cheerio';
import {
  isValidStoryPage,
  parseStoryPage,
  normalizeUrl,
} from './story-parser.js';
import {
  buildSearchQueries,
  generateSlugCandidates,
  scoreSearchCandidate,
  normalizeStoryUrl,
} from './url-fallback.js';

const client = axios.create({
  timeout: 15000,
  maxRedirects: 5,
  responseType: 'text',
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  },
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomDelay(min = 250, max = 700) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export class StoryFetcher {
  constructor({ logger, concurrencyLabel = 'backfill' } = {}) {
    this.logger = logger ?? (() => {});
    this.cache = new Map();
    this.concurrencyLabel = concurrencyLabel;
  }

  log(message, meta = {}) {
    this.logger(message, meta);
  }

  async fetchHtml(url, { retries = 2, delay = true } = {}) {
    const normalizedUrl = normalizeStoryUrl(url);
    let lastError = null;

    for (let attempt = 1; attempt <= retries; attempt += 1) {
      try {
        if (delay) {
          await sleep(randomDelay());
        }

        const response = await client.get(normalizedUrl);
        const finalUrl =
          response?.request?.res?.responseUrl ||
          response?.config?.url ||
          normalizedUrl;

        return {
          ok: true,
          url: normalizedUrl,
          finalUrl: normalizeUrl(finalUrl, normalizedUrl),
          status: response.status,
          html: response.data,
          redirected: normalizeUrl(finalUrl, normalizedUrl) !== normalizedUrl,
        };
      } catch (error) {
        lastError = error;
        await sleep(200 * attempt);
      }
    }

    return {
      ok: false,
      url: normalizedUrl,
      error: lastError,
      status: lastError?.response?.status ?? null,
      message:
        lastError?.response?.status
          ? `HTTP ${lastError.response.status}`
          : lastError?.code || lastError?.message || 'Unknown request failure',
    };
  }

  async tryDirectUrl(storyUrl) {
    const result = await this.fetchHtml(storyUrl);
    if (!result.ok) {
      return {
        success: false,
        error: result.message,
        fetch_method: 'axios',
      };
    }

    if (!isValidStoryPage(result.html, result.finalUrl)) {
      return {
        success: false,
        error: 'Invalid story page response',
        fetch_method: 'axios',
      };
    }

    const parsed = parseStoryPage(result.html, result.finalUrl);
    if (!parsed.is_valid) {
      return {
        success: false,
        error: 'Story page parsed but content was not meaningful',
        fetch_method: 'axios',
      };
    }

    return {
      success: true,
      ...parsed,
      fetch_method: 'axios',
      story_status: result.redirected ? 'redirected' : 'success',
      redirected: result.redirected,
    };
  }

  async trySlugFallback(storyUrl) {
    const candidates = generateSlugCandidates(storyUrl).filter(
      (candidate) => candidate.method === 'fallback_slug'
    );

    for (const candidate of candidates) {
      const result = await this.tryDirectUrl(candidate.url);
      if (result.success) {
        return {
          ...result,
          fetch_method: 'fallback_slug',
          story_status: 'resolved_by_fallback',
          story_source_url: result.story_url,
        };
      }
    }

    return {
      success: false,
      error: 'Slug fallback candidates did not resolve to a valid story page',
      fetch_method: 'fallback_slug',
    };
  }

  parseSearchCandidates(html, baseUrl, originalUrl) {
    const $ = cheerio.load(html);
    const seen = new Set();
    const candidates = [];

    $('article .awr h2.entry-title a[href*="/tipitaka/"], article .awr a[href*="/tipitaka/"]').each(
      (_, anchor) => {
        const href = normalizeUrl($(anchor).attr('href'), baseUrl);
        const title = $(anchor).text().replace(/\s+/g, ' ').trim();

        if (!href || /#comments$/i.test(href) || seen.has(href)) {
          return;
        }

        seen.add(href);
        candidates.push({
          href,
          title,
          score: scoreSearchCandidate(href, title, originalUrl),
        });
      }
    );

    return candidates
      .filter((candidate) => candidate.score >= 4)
      .sort((left, right) => right.score - left.score || left.href.length - right.href.length);
  }

  async trySearchFallback(storyUrl, record) {
    const queries = buildSearchQueries(storyUrl, record).slice(0, 2);

    for (const query of queries) {
      const searchUrl = `https://samaggi-phala.or.id/?s=${encodeURIComponent(query)}`;
      const searchResult = await this.fetchHtml(searchUrl);
      if (!searchResult.ok || !searchResult.html) {
        continue;
      }

      const candidates = this.parseSearchCandidates(searchResult.html, searchUrl, storyUrl).slice(0, 3);
      for (const candidate of candidates) {
        const result = await this.tryDirectUrl(candidate.href);
        if (result.success) {
          return {
            ...result,
            fetch_method: 'search',
            story_status: 'resolved_by_fallback',
            story_source_url: result.story_url,
          };
        }
      }
    }

    return {
      success: false,
      error: 'Search fallback did not find a confident valid story page',
      fetch_method: 'search',
    };
  }

  async tryPlaywrightFallback(storyUrl) {
    let playwright;
    try {
      playwright = await import('playwright');
    } catch {
      return {
        success: false,
        error: 'Playwright not installed',
        fetch_method: 'playwright',
      };
    }

    const browser = await playwright.chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
      });
      await page.goto(storyUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(1500);
      await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
      const html = await page.content();
      const finalUrl = page.url();

      if (!isValidStoryPage(html, finalUrl)) {
        return {
          success: false,
          error: 'Rendered page was not a valid story page',
          fetch_method: 'playwright',
        };
      }

      const parsed = parseStoryPage(html, finalUrl);
      if (!parsed.is_valid) {
        return {
          success: false,
          error: 'Rendered story content was not meaningful',
          fetch_method: 'playwright',
        };
      }

      return {
        success: true,
        ...parsed,
        fetch_method: 'playwright',
        story_status: normalizeStoryUrl(finalUrl) !== normalizeStoryUrl(storyUrl) ? 'redirected' : 'success',
      };
    } finally {
      await browser.close();
    }
  }

  async backfill(record) {
    const key = normalizeStoryUrl(record.story_url || '');
    if (!key) {
      return {
        success: false,
        story_status: 'skipped_no_story_url',
        fetch_method: '',
        error: 'Record does not have story_url',
      };
    }

    if (this.cache.has(key)) {
      return this.cache.get(key);
    }

    const task = (async () => {
      const direct = await this.tryDirectUrl(key);
      if (direct.success) {
        return direct;
      }

      const slugFallback = await this.trySlugFallback(key);
      if (slugFallback.success) {
        return slugFallback;
      }

      const searchFallback = await this.trySearchFallback(key, record);
      if (searchFallback.success) {
        return searchFallback;
      }

      const playwrightFallback = await this.tryPlaywrightFallback(key);
      if (playwrightFallback.success) {
        return playwrightFallback;
      }

      return {
        success: false,
        story_status: 'failed',
        fetch_method: playwrightFallback.fetch_method || 'search',
        error:
          playwrightFallback.error ||
          searchFallback.error ||
          slugFallback.error ||
          direct.error ||
          'Backfill failed',
      };
    })();

    this.cache.set(key, task);
    return task;
  }
}
