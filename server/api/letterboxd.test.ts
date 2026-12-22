import LetterboxdAPI from '@server/api/letterboxd';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

describe('LetterboxdAPI', () => {
  const api = new LetterboxdAPI();

  it('parses film grid items and pagination from Letterboxd HTML', () => {
    const html = `
      <ul class="poster-list">
        <li class="poster-container">
          <div class="really-lazy-load" data-film-slug="parasite-2019" data-item-name="Parasite (2019)">
            <img alt="Parasite" />
          </div>
        </li>
        <li class="poster-container">
          <div class="react-component" data-item-slug="dune-part-two" data-film-name="Dune: Part Two (2024)">
            <img alt="Dune: Part Two" />
          </div>
        </li>
        <li class="poster-container">
          <div class="really-lazy-load" data-film-slug="parasite-2019" data-item-name="Parasite (2019)">
            <img alt="Parasite" />
          </div>
        </li>
      </ul>
      <div class="pagination">
        <a class="next" href="/janedoe/watchlist/page/2/">Older</a>
      </div>
    `;

    const parsed = api.parseFilmGrid(html);
    assert.equal(parsed.hasNextPage, true);
    assert.deepEqual(parsed.items, [
      { slug: 'parasite-2019', title: 'Parasite', year: 2019 },
      { slug: 'dune-part-two', title: 'Dune: Part Two', year: 2024 },
    ]);
  });

  it('normalizes watchlist and list URLs', () => {
    assert.equal(
      api.normalizeWatchlistUrl('@janedoe', 1),
      'https://letterboxd.com/janedoe/watchlist/'
    );
    assert.equal(
      api.normalizeWatchlistUrl('janedoe', 3),
      'https://letterboxd.com/janedoe/watchlist/page/3/'
    );
    assert.equal(
      api.normalizeListUrl(
        'https://letterboxd.com/dave/list/official-top-250-narrative-feature-films/page/2/',
        1
      ),
      'https://letterboxd.com/dave/list/official-top-250-narrative-feature-films/'
    );
    assert.equal(
      api.normalizeListUrl(
        'dave/list/official-top-250-narrative-feature-films',
        2
      ),
      'https://letterboxd.com/dave/list/official-top-250-narrative-feature-films/page/2/'
    );
  });
});
