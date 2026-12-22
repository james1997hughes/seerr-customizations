import type TheMovieDb from '@server/api/themoviedb';
import cacheManager from '@server/lib/cache';
import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';
import axios from 'axios';

export interface ParsedLetterboxdFilm {
  slug: string;
  title: string;
  year?: number;
}

export interface ParsedLetterboxdPage {
  items: ParsedLetterboxdFilm[];
  hasNextPage: boolean;
}

const LETTERBOXD_BASE_URL = 'https://letterboxd.com';

const decodeHtmlEntities = (text: string): string =>
  text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&apos;/g, "'");

const parseTitleAndYear = (
  rawName: string,
  slug: string
): { title: string; year?: number } => {
  const decoded = decodeHtmlEntities(rawName).trim();
  const match = decoded.match(/^(.*?)\s*\((\d{4})\)$/);
  if (match) {
    return {
      title: match[1].trim(),
      year: Number(match[2]),
    };
  }

  const slugYearMatch = slug.match(/-(\d{4})$/);
  return {
    title: decoded || slug.replace(/-/g, ' '),
    year: slugYearMatch ? Number(slugYearMatch[1]) : undefined,
  };
};

class LetterboxdAPI {
  public async fetchHtml(url: string): Promise<string> {
    const { flaresolverrUrl } = getSettings().letterboxd;
    const trimmedSolverUrl = flaresolverrUrl?.trim().replace(/\/+$/, '');

    if (trimmedSolverUrl) {
      const response = await axios.post<{
        status: string;
        message?: string;
        solution?: {
          status: number;
          response: string;
        };
      }>(
        `${trimmedSolverUrl}/v1`,
        {
          cmd: 'request.get',
          url,
          maxTimeout: 60000,
        },
        { timeout: 65000 }
      );

      if (response.data?.status !== 'ok' || !response.data.solution?.response) {
        throw new Error(
          `FlareSolverr failed for ${url}: ${response.data?.message ?? 'Unknown error'}`
        );
      }

      if (response.data.solution.status >= 400) {
        throw new Error(
          `Letterboxd returned HTTP ${response.data.solution.status} for ${url}`
        );
      }

      return response.data.solution.response;
    }

    const response = await axios.get<string>(url, {
      timeout: 30000,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    return response.data;
  }

  public parseFilmGrid(html: string): ParsedLetterboxdPage {
    const items: ParsedLetterboxdFilm[] = [];
    const seenSlugs = new Set<string>();

    // Match poster containers / react component divs that carry data-film-slug or data-item-slug
    const tagRegex =
      /<(?:div|li)[^>]*(?:data-film-slug|data-item-slug)="([^"]+)"[^>]*>/gi;

    let match: RegExpExecArray | null;
    while ((match = tagRegex.exec(html)) !== null) {
      const tag = match[0];
      const slug = match[1].trim();
      if (!slug || seenSlugs.has(slug)) {
        continue;
      }
      seenSlugs.add(slug);

      const itemNameMatch =
        tag.match(/data-item-name="([^"]*)"/i) ??
        tag.match(/data-film-name="([^"]*)"/i);

      let rawName = itemNameMatch?.[1] ?? '';
      if (!rawName) {
        // Fallback: look ahead slightly for <img alt="...">
        const snippet = html.slice(match.index, match.index + 600);
        const altMatch = snippet.match(/<img[^>]*alt="([^"]*)"/i);
        rawName = altMatch?.[1] ?? '';
      }

      const { title, year } = parseTitleAndYear(rawName, slug);
      items.push({ slug, title, year });
    }

    const hasNextPage = /<a[^>]*class="[^"]*\bnext\b[^"]*"[^>]*href=/i.test(
      html
    );

    return { items, hasNextPage };
  }

  public normalizeWatchlistUrl(username: string, page = 1): string {
    const cleanUser = username.trim().replace(/^@/, '');
    return page > 1
      ? `${LETTERBOXD_BASE_URL}/${encodeURIComponent(cleanUser)}/watchlist/page/${page}/`
      : `${LETTERBOXD_BASE_URL}/${encodeURIComponent(cleanUser)}/watchlist/`;
  }

  public normalizeListUrl(listInput: string, page = 1): string {
    let cleanPath = listInput.trim();
    if (cleanPath.startsWith('http://') || cleanPath.startsWith('https://')) {
      try {
        const parsed = new URL(cleanPath);
        cleanPath = parsed.pathname;
      } catch {
        // Keep as-is if URL parsing fails
      }
    }
    cleanPath = cleanPath.replace(/^\/+|\/+$/g, '').replace(/\/page\/\d+$/, '');
    return page > 1
      ? `${LETTERBOXD_BASE_URL}/${cleanPath}/page/${page}/`
      : `${LETTERBOXD_BASE_URL}/${cleanPath}/`;
  }

  public async resolveTmdbId(
    film: ParsedLetterboxdFilm,
    tmdb: TheMovieDb
  ): Promise<number | null> {
    const cache = cacheManager.getCache('letterboxd').data;
    const cacheKey = `slug:${film.slug}`;
    const cached = cache.get<number>(cacheKey);
    if (cached) {
      return cached;
    }

    const findBestMatch = (
      results: { id: number; title: string; release_date?: string }[]
    ): number | null => {
      if (!results.length) {
        return null;
      }
      const normalizedTarget = film.title.toLowerCase();
      const exactMatch = results.find((r) => {
        const titleMatches = r.title.toLowerCase() === normalizedTarget;
        if (!titleMatches) {
          return false;
        }
        if (film.year && r.release_date) {
          return r.release_date.startsWith(String(film.year));
        }
        return true;
      });
      return (exactMatch ?? results[0]).id;
    };

    try {
      const searchRes = await tmdb.searchMovies({
        query: film.title,
        year: film.year,
      });
      let tmdbId = findBestMatch(searchRes.results);

      if (!tmdbId && film.year) {
        const fallbackRes = await tmdb.searchMovies({ query: film.title });
        tmdbId = findBestMatch(fallbackRes.results);
      }

      if (tmdbId) {
        cache.set(cacheKey, tmdbId);
        return tmdbId;
      }
    } catch (e) {
      logger.warn('TMDB search failed while resolving Letterboxd film', {
        label: 'Letterboxd',
        slug: film.slug,
        errorMessage: e instanceof Error ? e.message : String(e),
      });
    }

    // Final fallback: fetch film page on Letterboxd for direct TMDB link
    try {
      const filmHtml = await this.fetchHtml(
        `${LETTERBOXD_BASE_URL}/film/${encodeURIComponent(film.slug)}/`
      );
      const tmdbLinkMatch = filmHtml.match(
        /https?:\/\/(?:www\.)?themoviedb\.org\/movie\/(\d+)/i
      );
      if (tmdbLinkMatch) {
        const tmdbId = Number(tmdbLinkMatch[1]);
        cache.set(cacheKey, tmdbId);
        return tmdbId;
      }
    } catch (e) {
      logger.debug('Fallback Letterboxd film page fetch failed', {
        label: 'Letterboxd',
        slug: film.slug,
        errorMessage: e instanceof Error ? e.message : String(e),
      });
    }

    return null;
  }
}

export const letterboxdApi = new LetterboxdAPI();
export default LetterboxdAPI;
