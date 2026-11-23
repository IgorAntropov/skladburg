import type { ApproveReplenishmentProposalRequest } from '@skladburg/contracts/wms/v1/replenishment_proposal';

import { ReplenishmentProposalService } from '@skladburg/contracts/wms/v1/replenishment_proposal';

import type {
  ApiErrorValue,
  CommandValue,
} from '@/shared/api';

import {
  getFieldViolations,
  parseApiError,
  useApiClient,
  useCommand,
} from '@/shared/api';

interface ReplenishmentApprovalCallbacksValue {
  onApproved: (dealId: string) => void;
  onTermsChanged: () => void;
}

type ReplenishmentApprovalRequestValue = Pick<ApproveReplenishmentProposalRequest,
  'calculationToken' | 'expectedTotal' | 'productId' | 'warehouseId'>;

export const isReplenishmentTermsChanged = (error: ApiErrorValue | undefined): boolean => error !== undefined && getFieldViolations(error)
  .some(({ fieldPath, ruleId }) => fieldPath === 'calculation_token' && ruleId === 'replenishment.terms_changed');

export const useApproveReplenishmentProposal = (
  request: ReplenishmentApprovalRequestValue,
  { onApproved, onTermsChanged }: ReplenishmentApprovalCallbacksValue,
): CommandValue => {
  const api = useApiClient();
  return useCommand({
    execute: async (idempotencyKey) => {
      try {
        return await api.service(ReplenishmentProposalService).approveReplenishmentProposal({ ...request, idempotencyKey });
      }
      catch (error) {
        if (isReplenishmentTermsChanged(parseApiError(error))) {
          onTermsChanged();
        }
        throw error;
      }
    },
    method: ReplenishmentProposalService.method.approveReplenishmentProposal,
    onSuccess: ({ dealId }) => {
      onApproved(dealId);
    },
  });
};
