import type {
  DealReviewCounterparty,
  GetDealReviewContextResponse,
} from '@skladburg/contracts/reputation/v1/reputation';
import type { UseQueryResult } from '@tanstack/react-query';

import { ReputationService } from '@skladburg/contracts/reputation/v1/reputation';
import {
  skipToken,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import {
  useActingContext,
  useApiClient,
} from '@/shared/api';

import { createReviewQueryMeta } from './reviewQueryMeta';

export const createDealReviewMethod = ReputationService.method.createDealReview;

const reviewContextKey = (organizationId: string | undefined, userId: string | undefined, dealId: string): readonly unknown[] =>
  ['deal-reviews', organizationId, userId, dealId];

export const useDealReviewContext = (dealId: string): UseQueryResult<GetDealReviewContextResponse> => {
  const client = useApiClient();
  const { organizationId, userId } = useActingContext();
  const canRead = organizationId !== undefined && userId !== undefined;

  return useQuery({
    meta: createReviewQueryMeta(organizationId, userId),
    queryFn: canRead ? ({ signal }) => client.service(ReputationService).getDealReviewContext({ dealId }, { signal }) : skipToken,
    queryKey: reviewContextKey(organizationId, userId, dealId),
  });
};

export const useApplyPublishedReview = (dealId: string): ((counterparty: DealReviewCounterparty) => void) => {
  const queryClient = useQueryClient();
  const { organizationId, userId } = useActingContext();

  return (counterparty) => {
    const queryKey = reviewContextKey(organizationId, userId, dealId);

    queryClient.setQueryData<GetDealReviewContextResponse>(queryKey, cached => cached === undefined
      ? undefined
      : {
          ...cached,
          counterparties: cached.counterparties.map(current => (
            current.organizationId === counterparty.organizationId ? counterparty : current
          )),
        });
    void queryClient.invalidateQueries({ queryKey });
    void queryClient.invalidateQueries({ queryKey: ['organization-reviews', organizationId, userId, counterparty.organizationId] });
  };
};
