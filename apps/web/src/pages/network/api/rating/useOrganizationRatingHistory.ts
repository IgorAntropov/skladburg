import type { ListOrganizationRatingChangesResponse } from '@skladburg/contracts/reputation/v1/organization_rating';
import type {
  InfiniteData,
  UseInfiniteQueryResult,
} from '@tanstack/react-query';

import { OrganizationRatingService } from '@skladburg/contracts/reputation/v1/organization_rating';
import {
  skipToken,
  useInfiniteQuery,
} from '@tanstack/react-query';

import {
  useActingContext,
  useApiClient,
} from '@/shared/api';

import { createRatingQueryMeta } from './ratingQueryMeta';

const PAGE_SIZE = 10;

const getNextPageToken = ({ page }: ListOrganizationRatingChangesResponse): string | undefined => {
  const nextPageToken = page?.nextPageToken;

  return nextPageToken === '' ? undefined : nextPageToken;
};

export const useOrganizationRatingHistory = (
  ratedOrganizationId: string,
): UseInfiniteQueryResult<InfiniteData<ListOrganizationRatingChangesResponse, string>> => {
  const client = useApiClient();
  const { organizationId, userId } = useActingContext();
  const canRead = organizationId === ratedOrganizationId && userId !== undefined;

  return useInfiniteQuery({
    getNextPageParam: getNextPageToken,
    initialPageParam: '',
    meta: createRatingQueryMeta(organizationId, userId),
    queryFn: canRead
      ? ({ pageParam, signal }): Promise<ListOrganizationRatingChangesResponse> => client.service(OrganizationRatingService)
          .listOrganizationRatingChanges({ page: { pageSize: PAGE_SIZE, pageToken: pageParam } }, { signal })
      : skipToken,
    queryKey: ['organization-rating-history', organizationId, userId, ratedOrganizationId],
  });
};
