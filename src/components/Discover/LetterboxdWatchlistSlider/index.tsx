import Slider from '@app/components/Slider';
import TmdbTitleCard from '@app/components/TitleCard/TmdbTitleCard';
import useSettings from '@app/hooks/useSettings';
import { useUser } from '@app/hooks/useUser';
import defineMessages from '@app/utils/defineMessages';
import { ArrowRightCircleIcon } from '@heroicons/react/24/outline';
import type { MovieResult } from '@server/models/Search';
import Link from 'next/link';
import { useIntl } from 'react-intl';
import useSWR from 'swr';

const messages = defineMessages(
  'components.Discover.LetterboxdWatchlistSlider',
  {
    letterboxdWatchlist: 'Letterboxd Watchlist',
    emptyWatchlist:
      'No movies found in your Letterboxd watchlist. Make sure your Letterboxd watchlist is public.',
  }
);

const LetterboxdWatchlistSlider = () => {
  const intl = useIntl();
  const { user } = useUser();
  const { currentSettings } = useSettings();

  const letterboxdEnabled =
    currentSettings.letterboxdEnabled && Boolean(user?.settings);

  const { data, error } = useSWR<{
    page: number;
    totalPages: number;
    totalResults: number;
    results: MovieResult[];
  }>(letterboxdEnabled ? '/api/v1/discover/letterboxd/watchlist' : null, {
    revalidateOnMount: true,
  });

  if (!currentSettings.letterboxdEnabled || error) {
    return null;
  }

  if (data && data.results.length === 0) {
    return null;
  }

  return (
    <>
      <div className="slider-header">
        <Link href="/discover/letterboxd/watchlist" className="slider-title">
          <span>{intl.formatMessage(messages.letterboxdWatchlist)}</span>
          <ArrowRightCircleIcon />
        </Link>
      </div>
      <Slider
        sliderKey="letterboxd-watchlist"
        isLoading={!data}
        isEmpty={!!data && data.results.length === 0}
        emptyMessage={intl.formatMessage(messages.emptyWatchlist)}
        items={data?.results.map((item) => (
          <TmdbTitleCard
            id={item.id}
            key={`letterboxd-watchlist-item-${item.id}`}
            tmdbId={item.id}
            type="movie"
          />
        ))}
      />
    </>
  );
};

export default LetterboxdWatchlistSlider;
