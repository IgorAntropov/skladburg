import type {
  InfiniteData,
  UseInfiniteQueryResult,
} from '@tanstack/react-query';

import {
  keepPreviousData,
  skipToken,
  useInfiniteQuery,
} from '@tanstack/react-query';

import {
  getFieldViolations,
  getOrganizationScope,
  parseApiError,
  useActingContext,
  useApiClient,
} from '@/shared/api';

import type {
  ShowcaseListParamsValue,
  ShowcasePageValue,
} from './listingTypes';

import { fetchShowcaseListings } from './fetchShowcaseListings';
import { listingKeys } from './listingKeys';
import { createShowcaseQueryMeta } from './listingQueryMeta';

const FIRST_PAGE_TOKEN = '';

type ShowcaseQueryResultValue = Omit<UseInfiniteQueryResult<InfiniteData<ShowcasePageValue, string>>, 'fetchNextPage'> & {
  fetchNextPage: () => Promise<void>;
};

const getNextPageToken = (lastPage: ShowcasePageValue): string | undefined => (
  lastPage.nextPageToken === '' ? undefined : lastPage.nextPageToken
);

export const useShowcaseListingsQuery = (
  params: ShowcaseListParamsValue,
): ShowcaseQueryResultValue => {
  const client = useApiClient();
  const { organizationId } = useActingContext();

  const isRequested = organizationId !== undefined;

  const organizationScope = getOrganizationScope(organizationId);
  const query = useInfiniteQuery<
    ShowcasePageValue, Error, InfiniteData<ShowcasePageValue, string>, ReturnType<typeof listingKeys.showcase>, string
  >({
    getNextPageParam: getNextPageToken,
    initialPageParam: FIRST_PAGE_TOKEN,
    meta: createShowcaseQueryMeta(),
    placeholderData: (previous, previousQuery) => previousQuery?.queryKey[2] === organizationScope ? keepPreviousData(previous) : undefined,
    queryFn: isRequested
      ? ({ pageParam, signal }): Promise<ShowcasePageValue> => fetchShowcaseListings(client, params, pageParam, signal)
      : skipToken,
    queryKey: listingKeys.showcase(organizationScope, params),
  });

  const fetchNextPage = async (): Promise<void> => {
    const { error } = await query.fetchNextPage({ cancelRefetch: false });
    if (error !== null && getFieldViolations(parseApiError(error)).some(violation => violation.ruleId === 'page_token.invalid')) {
      await query.refetch();
    }
  };

  return { ...query, fetchNextPage };
};
