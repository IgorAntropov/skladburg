import type {
  GetReplenishmentPolicyResponse,
  ReplenishmentPolicy,
} from '@skladburg/contracts/wms/v1/replenishment_policy';
import type { UseQueryResult } from '@tanstack/react-query';

import { ReplenishmentPolicyService } from '@skladburg/contracts/wms/v1/replenishment_policy';
import {
  skipToken,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import type { CommandValue } from '@/shared/api';
import type { CommandFormValue } from '@/shared/lib/form';

import {
  createOrganizationQueryMeta,
  useActingContext,
  useApiClient,
  useCommand,
} from '@/shared/api';
import { useCommandForm } from '@/shared/lib/form';

import type { ReplenishmentPolicyTranslate } from '../i18n/replenishmentPolicyRu';
import type {
  ReplenishmentPolicyDraftValue,
  ReplenishmentPolicyFieldsValue,
} from '../model/replenishmentPolicyForm';
import type { WarehouseWorkspaceScopeValue } from './warehouseWorkspaceKey';

import {
  mapReplenishmentPolicyViolation,
  REPLENISHMENT_POLICY_RULES,
  toReplenishmentPolicyDraft,
  toReplenishmentPolicySettings,
  validateReplenishmentPolicyDraft,
} from '../model/replenishmentPolicyForm';
import { useWarehouseCommandAttempt } from './useWarehouseCommands';
import { warehouseWorkspaceKey } from './warehouseWorkspaceKey';

export interface ReplenishmentPolicyScopeValue {
  productId: string;
  warehouseId: string;
}

const policyKey = (scope: WarehouseWorkspaceScopeValue, productId: string): readonly string[] =>
  [...warehouseWorkspaceKey(scope), 'replenishment-policy', productId];

const matchesScope = (policy: ReplenishmentPolicy, scope: ReplenishmentPolicyScopeValue, organizationId: string | undefined): boolean =>
  policy.organizationId === organizationId && policy.warehouseId === scope.warehouseId
  && policy.productId === scope.productId && policy.settings !== undefined;

const violationKeys = new Map<string, Parameters<ReplenishmentPolicyTranslate>[0]>([
  ['money.currency_unsupported', 'supplyPolicy.currencyUnsupported'],
  ['replenishment.amount_invalid', 'supplyPolicy.amountInvalid'],
  ['replenishment.auto_approval_within_budget', 'supplyPolicy.limitWithinBudget'],
  ['replenishment.counterparty_unavailable', 'supplyPolicy.counterpartyUnavailable'],
  ['replenishment.safety_stock_below_target', 'supplyPolicy.safetyBelowTarget'],
]);

const WATCHED_FIELDS = ['preferredCarrierOrganizationId', 'preferredSupplierOrganizationId'] as const;

export const useReplenishmentPolicy = (scope: ReplenishmentPolicyScopeValue): UseQueryResult<GetReplenishmentPolicyResponse> => {
  const client = useApiClient();
  const { organizationId, userId } = useActingContext();
  const canRead = organizationId !== undefined && userId !== undefined;

  return useQuery({
    gcTime: 0,
    meta: createOrganizationQueryMeta(canRead ? organizationId : undefined, ['replenishmentPolicyChanged', 'dealChanged']),
    queryFn: canRead
      ? async ({ signal }) => {
        const response = await client.service(ReplenishmentPolicyService).getReplenishmentPolicy(scope, { signal });
        if (response.policy !== undefined && !matchesScope(response.policy, scope, organizationId)) {
          throw new Error('The replenishment policy does not match the current warehouse and product');
        }
        return response;
      }
      : skipToken,
    queryKey: policyKey({ ...scope, organizationId, userId }, scope.productId),
    refetchOnWindowFocus: true,
  });
};

const useConfirmPolicy = (scope: ReplenishmentPolicyScopeValue): ((policy: ReplenishmentPolicy) => void) => {
  const queryClient = useQueryClient();
  const { organizationId, userId } = useActingContext();
  const queryKey = policyKey({ ...scope, organizationId, userId }, scope.productId);
  return (policy) => {
    if (!matchesScope(policy, scope, organizationId)) {
      return;
    }
    queryClient.setQueryData<GetReplenishmentPolicyResponse>(queryKey, (current) => {
      if (current === undefined || (current.policy?.version ?? 0n) >= policy.version) {
        return current;
      }
      return { ...current, policy };
    });
    void queryClient.invalidateQueries({ exact: true, queryKey });
  };
};

export const useSetReplenishmentAutoApproval = (
  scope: ReplenishmentPolicyScopeValue, expectedVersion: bigint, isEnabled: boolean,
): CommandValue => {
  const api = useApiClient();
  const { organizationId } = useActingContext();
  const attempt = useWarehouseCommandAttempt<ReplenishmentPolicy>();
  const confirmPolicy = useConfirmPolicy(scope);
  return useCommand({
    execute: idempotencyKey => attempt(idempotencyKey, async () => {
      const { policy } = await api.service(ReplenishmentPolicyService).setReplenishmentAutoApproval({
        ...scope, expectedVersion, idempotencyKey, isEnabled,
      });
      if (policy === undefined || !matchesScope(policy, scope, organizationId)) {
        throw new Error('The updated replenishment policy does not match the current warehouse and product');
      }
      return policy;
    }),
    method: ReplenishmentPolicyService.method.setReplenishmentAutoApproval,
    onSuccess: confirmPolicy,
  });
};

export const useReplenishmentPolicyForm = (
  scope: ReplenishmentPolicyScopeValue,
  initialPolicy: ReplenishmentPolicy | undefined,
  expectedVersion: bigint,
  onSave: () => void,
  t: ReplenishmentPolicyTranslate,
): CommandFormValue<ReplenishmentPolicyDraftValue> => {
  const client = useApiClient();
  const { organizationId } = useActingContext();
  const attempt = useWarehouseCommandAttempt<ReplenishmentPolicy>();
  const confirmPolicy = useConfirmPolicy(scope);

  return useCommandForm<ReplenishmentPolicyDraftValue, ReplenishmentPolicy, ReplenishmentPolicyFieldsValue>({
    defaultValues: toReplenishmentPolicyDraft(initialPolicy?.settings),
    execute: (values, idempotencyKey) => attempt(idempotencyKey, async () => {
      const { policy } = await client.service(ReplenishmentPolicyService).saveReplenishmentPolicy({
        ...scope, expectedVersion, idempotencyKey, settings: toReplenishmentPolicySettings(values),
      });
      if (policy === undefined || !matchesScope(policy, scope, organizationId)) {
        throw new Error('The saved replenishment policy does not match the current warehouse and product');
      }
      return policy;
    }),
    mapViolationPath: mapReplenishmentPolicyViolation,
    method: ReplenishmentPolicyService.method.saveReplenishmentPolicy,
    onSuccess: (policy) => {
      confirmPolicy(policy);
      onSave();
    },
    rules: REPLENISHMENT_POLICY_RULES,
    translateViolation: (ruleId) => {
      const key = violationKeys.get(ruleId);
      return key === undefined ? undefined : t(key);
    },
    validateValues: validateReplenishmentPolicyDraft,
    watchedFields: WATCHED_FIELDS,
  });
};
