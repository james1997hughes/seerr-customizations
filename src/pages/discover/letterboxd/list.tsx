import Header from '@app/components/Common/Header';
import ListView from '@app/components/Common/ListView';
import PageTitle from '@app/components/Common/PageTitle';
import useDiscover from '@app/hooks/useDiscover';
import ErrorPage from '@app/pages/_error';
import defineMessages from '@app/utils/defineMessages';
import type { MovieResult } from '@server/models/Search';
import type { NextPage } from 'next';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';

const messages = defineMessages('pages.discover.letterboxd.list', {
  letterboxdList: 'Letterboxd List',
});

const LetterboxdListPage: NextPage = () => {
  const intl = useIntl();
  const router = useRouter();
  const listParam =
    typeof router.query.list === 'string' ? router.query.list : '';
  const titleParam =
    typeof router.query.title === 'string' && router.query.title
      ? router.query.title
      : intl.formatMessage(messages.letterboxdList);

  const {
    isLoadingInitialData,
    isEmpty,
    isLoadingMore,
    isReachingEnd,
    titles,
    fetchMore,
    error,
  } = useDiscover<MovieResult>(
    '/api/v1/discover/letterboxd/list',
    listParam ? { list: listParam } : undefined
  );

  if (error) {
    return <ErrorPage statusCode={500} />;
  }

  return (
    <>
      <PageTitle title={titleParam} />
      <div className="mb-4">
        <Header>{titleParam}</Header>
      </div>
      <ListView
        items={titles}
        isEmpty={isEmpty}
        isLoading={
          isLoadingInitialData || (isLoadingMore && (titles?.length ?? 0) > 0)
        }
        isReachingEnd={isReachingEnd}
        onScrollBottom={fetchMore}
      />
    </>
  );
};

export default LetterboxdListPage;
