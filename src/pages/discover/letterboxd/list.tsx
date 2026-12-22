import DiscoverLetterboxd from '@app/components/Discover/DiscoverLetterboxd';
import defineMessages from '@app/utils/defineMessages';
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

  return (
    <DiscoverLetterboxd
      title={titleParam}
      endpoint="/api/v1/discover/letterboxd/list"
      extraParams={listParam ? { list: listParam } : undefined}
    />
  );
};

export default LetterboxdListPage;
