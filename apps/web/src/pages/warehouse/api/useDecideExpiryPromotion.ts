import type { DecideExpiryPromotionRequest } from '@skladburg/contracts/wms/v1/expiry_promotion';

import { ErrorCode } from '@skladburg/contracts/common/v1/error';
import { WarehouseExpiryPromotionService } from '@skladburg/contracts/wms/v1/expiry_promotion';

import type { CommandValue } from '@/shared/api';

import {
  getFieldViolations,
  parseApiError,
  useApiClient,
  useCommand,
} from '@/shared/api';

type PromotionDecisionRequestValue = Pick<DecideExpiryPromotionRequest,
  'batchId' | 'decision' | 'expectedVersion' | 'proposalToken' | 'warehouseId'>;

export const useDecideExpiryPromotion = (
  request: PromotionDecisionRequestValue, onDecided: () => void, onTermsChanged: () => void,
): CommandValue => {
  const api = useApiClient();
  return useCommand({
    execute: async (idempotencyKey) => {
      try {
        return await api.service(WarehouseExpiryPromotionService).decideExpiryPromotion({ ...request, idempotencyKey });
      }
      catch (error) {
        const parsed = parseApiError(error);
        if (parsed.code === ErrorCode.VERSION_CONFLICT
          || getFieldViolations(parsed).some(violation => violation.ruleId === 'promotion.terms_changed')) {
          onTermsChanged();
        }
        throw error;
      }
    },
    method: WarehouseExpiryPromotionService.method.decideExpiryPromotion,
    onSuccess: onDecided,
  });
};
