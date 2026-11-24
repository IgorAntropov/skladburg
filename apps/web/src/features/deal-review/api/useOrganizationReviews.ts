import type { ListOrganizationReviewsResponse } from '@skladburg/contracts/reputation/v1/reputation';
import type {
  InfiniteData,
  UseInfiniteQueryResult,
} from '@tanstack/react-query';

import { ReputationService } from '@skladburg/contracts/reputation/v1/reputation';
import {
  skipToken,
  useInfiniteQuery,
} from '@tanstack/react-query';

import {
  useActingContext,
  useApiClient,
} from '@/shared/api';

import { createReviewQueryMeta } from './reviewQueryMeta';

const PAGE_SIZE = 10;

const getNextPageToken = ({ page }: ListOrganizationReviewsResponse): string | undefined => {
  const nextPageToken = page?.nextPageToken;

  return nextPageToken === '' ? undefined : nextPageToken;
};

export const useOrganizationReviews = (
  reviewedOrganizationId: string,
  isAllowed: boolean,
): UseInfiniteQueryResult<InfiniteData<ListOrganizationReviewsResponse, string>> => {
  const client = useApiClient();
  const { organizationId, userId } = useActingContext();
  const canRead = isAllowed && organizationId !== undefined && userId !== undefined;

  return useInfiniteQuery({
    getNextPageParam: getNextPageToken,
    initialPageParam: '',
    meta: createReviewQueryMeta(organizationId, userId),
    queryFn: canRead
      ? ({ pageParam, signal }): Promise<ListOrganizationReviewsResponse> => client.service(ReputationService).listOrganizationReviews({
          organizationId: reviewedOrganizationId,
          page: { pageSize: PAGE_SIZE, pageToken: pageParam },
        }, { signal })
      : skipToken,
    queryKey: ['organization-reviews', organizationId, userId, reviewedOrganizationId],
  });
};
