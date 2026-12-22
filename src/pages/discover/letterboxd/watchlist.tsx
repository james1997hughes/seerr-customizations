import DiscoverLetterboxd from '@app/components/Discover/DiscoverLetterboxd';
import defineMessages from '@app/utils/defineMessages';
import type { NextPage } from 'next';
import { useIntl } from 'react-intl';

const messages = defineMessages('pages.discover.letterboxd.watchlist', {
  letterboxdWatchlist: 'Letterboxd Watchlist',
});

const LetterboxdWatchlistPage: NextPage = () => {
  const intl = useIntl();

  return (
    <DiscoverLetterboxd
      title={intl.formatMessage(messages.letterboxdWatchlist)}
      endpoint="/api/v1/discover/letterboxd/watchlist"
    />
  );
};

export default LetterboxdWatchlistPage;
