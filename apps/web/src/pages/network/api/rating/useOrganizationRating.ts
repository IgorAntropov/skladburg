import type { GetOrganizationRatingResponse } from '@skladburg/contracts/reputation/v1/organization_rating';
import type { UseQueryResult } from '@tanstack/react-query';

import { OrganizationRatingService } from '@skladburg/contracts/reputation/v1/organization_rating';
import {
  skipToken,
  useQuery,
} from '@tanstack/react-query';

import {
  useActingContext,
  useApiClient,
} from '@/shared/api';

import { createRatingQueryMeta } from './ratingQueryMeta';

export const useOrganizationRating = (
  ratedOrganizationId: string,
  isAllowed: boolean,
): UseQueryResult<GetOrganizationRatingResponse> => {
  const client = useApiClient();
  const { organizationId, userId } = useActingContext();
  const canRead = isAllowed && organizationId !== undefined && userId !== undefined;

  return useQuery({
    meta: createRatingQueryMeta(organizationId, userId),
    queryFn: canRead
      ? ({ signal }) => client.service(OrganizationRatingService).getOrganizationRating({ organizationId: ratedOrganizationId }, { signal })
      : skipToken,
    queryKey: ['organization-rating', organizationId, userId, ratedOrganizationId],
  });
};
