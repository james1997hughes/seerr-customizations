import type { ParsedLetterboxdFilm } from '@server/api/letterboxd';
import { letterboxdApi } from '@server/api/letterboxd';
import TheMovieDb from '@server/api/themoviedb';
import { DiscoverSliderType } from '@server/constants/discover';
import { getRepository } from '@server/datasource';
import DiscoverSlider from '@server/entity/DiscoverSlider';
import type { LetterboxdCachedFilm } from '@server/entity/LetterboxdCache';
import { LetterboxdCache } from '@server/entity/LetterboxdCache';
import { User } from '@server/entity/User';
import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';

const MAX_PAGES = 50;
const SYNC_COOLDOWN_MS = 15 * 60 * 1000;
const FULL_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;

class LetterboxdSync {
  private activeSyncs = new Map<string, Promise<LetterboxdCachedFilm[]>>();
  private lastAttemptAt = new Map<string, number>();
  private lastFullSyncAt = new Map<string, number>();

  public static watchlistKey(username: string): string {
    return `watchlist:${username.trim().toLowerCase().replace(/^@/, '')}`;
  }

  public static listKey(listPath: string): string {
    return `list:${letterboxdApi.normalizeListUrl(listPath, 1)}`;
  }

  public async getCachedEntry(
    key: string
  ): Promise<{ exists: boolean; items: LetterboxdCachedFilm[] }> {
    const repo = getRepository(LetterboxdCache);
    const entry = await repo.findOne({ where: { key } });
    return {
      exists: Boolean(entry),
      items: entry ? entry.getParsedItems() : [],
    };
  }

  public async getCachedItems(key: string): Promise<LetterboxdCachedFilm[]> {
    const { items } = await this.getCachedEntry(key);
    return items;
  }

  public async syncWatchlist(
    username: string,
    options?: { forceFull?: boolean }
  ): Promise<LetterboxdCachedFilm[]> {
    const cleanUser = username.trim().replace(/^@/, '');
    if (!cleanUser) {
      return [];
    }

    const key = LetterboxdSync.watchlistKey(cleanUser);
    return this.syncUrl(
      key,
      (page) => letterboxdApi.normalizeWatchlistUrl(cleanUser, page),
      options
    );
  }

  public async syncList(
    listInput: string,
    options?: { forceFull?: boolean }
  ): Promise<LetterboxdCachedFilm[]> {
    const trimmed = listInput.trim();
    if (!trimmed) {
      return [];
    }

    const key = LetterboxdSync.listKey(trimmed);
    return this.syncUrl(
      key,
      (page) => letterboxdApi.normalizeListUrl(trimmed, page),
      options
    );
  }

  private async syncUrl(
    key: string,
    getPageUrl: (page: number) => string,
    options?: { forceFull?: boolean }
  ): Promise<LetterboxdCachedFilm[]> {
    const existingPromise = this.activeSyncs.get(key);
    if (existingPromise) {
      return existingPromise;
    }

    const lastAttempt = this.lastAttemptAt.get(key) ?? 0;
    if (!options?.forceFull && Date.now() - lastAttempt < SYNC_COOLDOWN_MS) {
      return this.getCachedItems(key);
    }

    this.lastAttemptAt.set(key, Date.now());
    const promise = this.performSync(key, getPageUrl, options).finally(() => {
      this.activeSyncs.delete(key);
    });
    this.activeSyncs.set(key, promise);
    return promise;
  }

  private async performSync(
    key: string,
    getPageUrl: (page: number) => string,
    options?: { forceFull?: boolean }
  ): Promise<LetterboxdCachedFilm[]> {
    const repo = getRepository(LetterboxdCache);
    const existing = await repo.findOne({ where: { key } });
    const existingItems = existing ? existing.getParsedItems() : [];

    const firstPageHtml = await letterboxdApi.fetchHtml(getPageUrl(1));
    const firstPage = letterboxdApi.parseFilmGrid(firstPageHtml);

    if (firstPage.items.length === 0) {
      logger.debug('Letterboxd page returned no items', {
        label: 'Letterboxd Sync',
        key,
      });
      return existingItems;
    }

    const lastFullSync =
      this.lastFullSyncAt.get(key) ?? existing?.updatedAt?.getTime() ?? 0;
    const needsDailyFullSync =
      Date.now() - lastFullSync >= FULL_SYNC_INTERVAL_MS;

    const existingPage1 = existingItems.slice(0, firstPage.items.length);
    const page1Matches =
      existingItems.length > 0 &&
      existingPage1.length === firstPage.items.length &&
      firstPage.items.every(
        (item, idx) => item.slug === existingPage1[idx].slug
      ) &&
      (firstPage.hasNextPage ||
        existingItems.length === firstPage.items.length);

    if (!options?.forceFull && !needsDailyFullSync && page1Matches) {
      logger.debug('Letterboxd page 1 unchanged; skipping full scrape', {
        label: 'Letterboxd Sync',
        key,
      });
      return existingItems;
    }

    const allParsedFilms: ParsedLetterboxdFilm[] = [...firstPage.items];
    let page = 1;
    let hasNextPage = firstPage.hasNextPage;
    while (hasNextPage && page < MAX_PAGES) {
      page += 1;
      const html = await letterboxdApi.fetchHtml(getPageUrl(page));
      const parsed = letterboxdApi.parseFilmGrid(html);
      if (parsed.items.length === 0) {
        break;
      }
      allParsedFilms.push(...parsed.items);
      hasNextPage = parsed.hasNextPage;
    }

    // Build a lookup from existing items so known slugs don't need TMDB lookups
    const existingBySlug = new Map(existingItems.map((i) => [i.slug, i]));
    const tmdb = new TheMovieDb();
    const resolved: LetterboxdCachedFilm[] = [];
    const seenSlugs = new Set<string>();

    for (const film of allParsedFilms) {
      if (seenSlugs.has(film.slug)) {
        continue;
      }
      seenSlugs.add(film.slug);

      const cached = existingBySlug.get(film.slug);
      if (cached) {
        resolved.push(cached);
        continue;
      }

      const tmdbId = await letterboxdApi.resolveTmdbId(film, tmdb);
      if (tmdbId) {
        resolved.push({
          slug: film.slug,
          tmdbId,
          title: film.title,
          year: film.year,
        });
      }
    }

    const record = existing ?? new LetterboxdCache({ key });
    record.topSlug = firstPage.items[0]?.slug;
    record.items = JSON.stringify(resolved);
    await repo.save(record);
    this.lastFullSyncAt.set(key, Date.now());

    logger.info('Synced Letterboxd items', {
      label: 'Letterboxd Sync',
      key,
      pagesScraped: page,
      totalItems: resolved.length,
      dailyFullSync: needsDailyFullSync,
    });

    return resolved;
  }

  public async syncAll(): Promise<void> {
    if (!getSettings().letterboxd.enabled) {
      return;
    }

    const userRepo = getRepository(User);
    const users = await userRepo.find({
      relations: { settings: true },
    });

    for (const user of users) {
      const username = user.settings?.letterboxdUsername?.trim();
      if (!username) {
        continue;
      }
      try {
        await this.syncWatchlist(username);
      } catch (e) {
        logger.error('Failed to sync user Letterboxd watchlist', {
          label: 'Letterboxd Sync',
          userId: user.id,
          username,
          errorMessage: e instanceof Error ? e.message : String(e),
        });
      }
    }

    const sliderRepo = getRepository(DiscoverSlider);
    const listSliders = await sliderRepo.find({
      where: {
        type: DiscoverSliderType.LETTERBOXD_LIST,
        enabled: true,
      },
    });

    for (const slider of listSliders) {
      if (!slider.data?.trim()) {
        continue;
      }
      try {
        await this.syncList(slider.data);
      } catch (e) {
        logger.error('Failed to sync Letterboxd list slider', {
          label: 'Letterboxd Sync',
          sliderId: slider.id,
          list: slider.data,
          errorMessage: e instanceof Error ? e.message : String(e),
        });
      }
    }
  }
}

export const letterboxdSync = new LetterboxdSync();
export default LetterboxdSync;
