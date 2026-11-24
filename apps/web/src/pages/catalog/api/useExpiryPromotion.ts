import type {
  GetExpiryPromotionResponse,
  OrderExpiryPromotionRequest,
} from '@skladburg/contracts/wms/v1/expiry_promotion';
import type { UseQueryResult } from '@tanstack/react-query';

import {
  marketChannel,
  organizationChannel,
  userChannel,
} from '@skladburg/contracts/runtime';
import { WarehouseExpiryPromotionService } from '@skladburg/contracts/wms/v1/expiry_promotion';
import {
  skipToken,
  useQuery,
} from '@tanstack/react-query';

import type { CommandValue } from '@/shared/api';

import {
  getFieldViolations,
  parseApiError,
  useActingContext,
  useApiClient,
  useCommand,
} from '@/shared/api';

type ExpiryPromotionOrderValue = Omit<OrderExpiryPromotionRequest, '$typeName' | 'idempotencyKey'>;

export const useExpiryPromotion = (promotionId: string): UseQueryResult<GetExpiryPromotionResponse> => {
  const api = useApiClient();
  const { organizationId, userId } = useActingContext();
  return useQuery({
    gcTime: 0,
    meta: organizationId === undefined || userId === undefined
      ? undefined
      : {
          channels: [organizationChannel(organizationId), userChannel(userId), marketChannel()],
          eventCases: ['expiryPromotionsChanged', 'listingsChanged', 'warehouseChanged', 'userChanged'],
        },
    queryFn: organizationId === undefined || userId === undefined
      ? skipToken
      : ({ signal }) => api.service(WarehouseExpiryPromotionService).getExpiryPromotion({ promotionId }, { signal }),
    queryKey: ['expiry-promotion', organizationId, userId, promotionId],
    refetchInterval: ({ state }) => (state.data?.quotes.length ?? 0) > 0 ? 30_000 : false,
    refetchOnWindowFocus: true,
  });
};

export const useOrderExpiryPromotion = (
  request: ExpiryPromotionOrderValue, onOrdered: (dealId: string) => void, onRefresh: () => void,
): CommandValue => {
  const api = useApiClient();
  return useCommand({
    execute: async (idempotencyKey) => {
      try {
        return await api.service(WarehouseExpiryPromotionService).orderExpiryPromotion({ ...request, idempotencyKey });
      }
      catch (error) {
        if (getFieldViolations(parseApiError(error)).some(violation => violation.ruleId.startsWith('promotion.'))) {
          onRefresh();
        }
        throw error;
      }
    },
    method: WarehouseExpiryPromotionService.method.orderExpiryPromotion,
    onSuccess: ({ dealId }) => { onOrdered(dealId); },
  });
};
