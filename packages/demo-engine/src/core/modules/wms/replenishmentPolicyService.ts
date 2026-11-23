import type {
  Interceptor,
  ServiceImpl,
} from '@connectrpc/connect';

import {
  create,
  equals,
  fromBinary,
  toBinary,
} from '@bufbuild/protobuf';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import { organizationChannel } from '@skladburg/contracts/runtime';
import {
  GetReplenishmentPolicyResponseSchema,
  type ReplenishmentPolicy,
  ReplenishmentPolicySchema,
  ReplenishmentPolicyService,
  type ReplenishmentPolicySettings,
  ReplenishmentPolicySettingsSchema,
  SaveReplenishmentPolicyResponseSchema,
} from '@skladburg/contracts/wms/v1/replenishment_policy';
import { ReplenishmentPolicyChangedSchema } from '@skladburg/contracts/wms/v1/replenishment_policy_events';

import type { PermissionCallerValue } from '../../access/index';
import type {
  IDomainErrors,
  ViolationValue,
} from '../../errors/index';
import type { EngineRequestHandler } from '../../router/engineRouter';
import type { IStateReader } from '../../state/index';
import type { IModuleRuntime } from '../moduleRuntime';

import { isWarehouseInScope } from '../../access/permissionScope';
import {
  createContextFetchHandler,
  createPathDispatcher,
  createServiceRouter,
} from '../../router/engineRouter';
import {
  isOrganizationVisibleToViewer,
  isProfileVerified,
} from '../../visibility/index';
import { SUPPORTED_CURRENCY_CODE } from '../catalog/catalogRules';

const MAX_POLICY_VERSION = 2_147_483_647n;

interface ReplenishmentPolicyKeyValue {
  organizationId: string;
  productId: string;
  warehouseId: string;
}

const policyRecordId = ({ organizationId, productId, warehouseId }: ReplenishmentPolicyKeyValue): string =>
  `${organizationId}/${warehouseId}/${productId}`;

const authorizePair = (
  reader: IStateReader,
  errors: IDomainErrors,
  caller: PermissionCallerValue,
  permission: 'auto_order_manage' | 'auto_order_view',
  { productId, warehouseId }: Omit<ReplenishmentPolicyKeyValue, 'organizationId'>,
): ReplenishmentPolicyKeyValue => {
  if (caller.admission.kind !== 'membership') {
    throw errors.permissionDenied(permission);
  }
  const { organizationId } = caller;
  if (!caller.permissions.some(grant => grant.permission === 'warehouse_view' && isWarehouseInScope(grant, warehouseId))) {
    throw errors.permissionDenied('warehouse_view', warehouseId);
  }
  if (reader.get('warehouses', warehouseId)?.tenantId !== organizationId) {
    throw errors.notFound(EntityKind.WAREHOUSE);
  }
  if (reader.get('products', productId)?.tenantId !== organizationId) {
    throw errors.notFound(EntityKind.PRODUCT);
  }
  return { organizationId, productId, warehouseId };
};

const readPolicy = (reader: IStateReader, errors: IDomainErrors, key: ReplenishmentPolicyKeyValue): ReplenishmentPolicy | undefined => {
  const id = policyRecordId(key);
  const record = reader.get('replenishmentPolicies', id);
  if (record === undefined) {
    return undefined;
  }
  const policy = fromBinary(ReplenishmentPolicySchema, record.bytes);
  if (policyRecordId(policy) !== id || record.lookupKey !== key.organizationId || record.scopeId !== key.warehouseId
    || policy.settings === undefined || policy.version < 1n || policy.version > MAX_POLICY_VERSION) {
    throw errors.internal();
  }
  return policy;
};

const isAvailableCounterparty = (
  reader: IStateReader,
  organizationId: string,
  counterpartyId: string,
  kind: ProfileKind,
): boolean => {
  const counterparty = reader.get('organizations', counterpartyId);
  return counterpartyId !== organizationId && counterparty !== undefined
    && isOrganizationVisibleToViewer(reader, organizationId, counterparty)
    && isProfileVerified(counterparty, kind);
};

const validateSettings = (
  reader: IStateReader,
  errors: IDomainErrors,
  organizationId: string,
  settings: ReplenishmentPolicySettings,
): void => {
  const { autoApprovalLimit, orderBudget, safetyStockDays, targetStockDays } = settings;
  const { preferredCarrierOrganizationId, preferredSupplierOrganizationId } = settings;
  const violations: ViolationValue[] = [];
  if (safetyStockDays !== undefined && targetStockDays !== undefined && safetyStockDays >= targetStockDays) {
    violations.push({ fieldPath: 'settings.safety_stock_days', ruleId: 'replenishment.safety_stock_below_target' });
  }
  if (orderBudget !== undefined && orderBudget.currencyCode !== SUPPORTED_CURRENCY_CODE) {
    violations.push({ fieldPath: 'settings.order_budget.currency_code', ruleId: 'money.currency_unsupported' });
  }
  if (autoApprovalLimit !== undefined && autoApprovalLimit.currencyCode !== SUPPORTED_CURRENCY_CODE) {
    violations.push({ fieldPath: 'settings.auto_approval_limit.currency_code', ruleId: 'money.currency_unsupported' });
  }
  if (autoApprovalLimit !== undefined && orderBudget !== undefined && autoApprovalLimit.amountMinor > orderBudget.amountMinor) {
    violations.push({ fieldPath: 'settings.auto_approval_limit.amount_minor', ruleId: 'replenishment.auto_approval_within_budget' });
  }
  if (preferredSupplierOrganizationId !== undefined
    && !isAvailableCounterparty(reader, organizationId, preferredSupplierOrganizationId, ProfileKind.SUPPLIER)) {
    violations.push({ fieldPath: 'settings.preferred_supplier_organization_id', ruleId: 'replenishment.counterparty_unavailable' });
  }
  if (preferredCarrierOrganizationId !== undefined
    && !isAvailableCounterparty(reader, organizationId, preferredCarrierOrganizationId, ProfileKind.CARRIER)) {
    violations.push({ fieldPath: 'settings.preferred_carrier_organization_id', ruleId: 'replenishment.counterparty_unavailable' });
  }
  if (violations.length > 0) {
    throw errors.validationFailed(violations);
  }
};

export const createReplenishmentPolicyService = (runtime: IModuleRuntime): ServiceImpl<typeof ReplenishmentPolicyService> => {
  const { command, errors, guard, idempotency, outbox, read } = runtime;
  const { method } = ReplenishmentPolicyService;

  return {
    getReplenishmentPolicy: (request, context) => {
      const caller = guard.guardPermissionCall(read, method.getReplenishmentPolicy, request, context.requestHeader);
      const key = authorizePair(read, errors, caller, 'auto_order_view', request);
      return create(GetReplenishmentPolicyResponseSchema, { policy: readPolicy(read, errors, key) });
    },
    saveReplenishmentPolicy: (request, context) => command((transaction) => {
      const caller = guard.guardPermissionCall(transaction, method.saveReplenishmentPolicy, request, context.requestHeader);
      const key = authorizePair(transaction, errors, caller, 'auto_order_manage', request);
      return idempotency.run(transaction, {
        handler: () => {
          const current = readPolicy(transaction, errors, key);
          const version = current?.version ?? 0n;
          if (request.expectedVersion !== version) {
            throw errors.versionConflict(EntityKind.WAREHOUSE, Number(version));
          }
          const { settings } = request;
          if (settings === undefined) {
            throw errors.internal();
          }
          validateSettings(transaction, errors, key.organizationId, settings);
          if (current?.settings !== undefined && equals(ReplenishmentPolicySettingsSchema, current.settings, settings)) {
            return create(SaveReplenishmentPolicyResponseSchema, { policy: current });
          }
          if (version >= MAX_POLICY_VERSION) {
            throw errors.unavailable();
          }
          const policy = create(ReplenishmentPolicySchema, { ...key, settings, version: version + 1n });
          transaction.put('replenishmentPolicies', {
            bytes: toBinary(ReplenishmentPolicySchema, policy),
            id: policyRecordId(key),
            lookupKey: key.organizationId,
            scopeId: key.warehouseId,
          });
          outbox.add(transaction, organizationChannel(key.organizationId), {
            case: 'replenishmentPolicyChanged',
            value: create(ReplenishmentPolicyChangedSchema, { organizationId: key.organizationId }),
          });
          return create(SaveReplenishmentPolicyResponseSchema, { policy });
        },
        idempotencyKey: request.idempotencyKey,
        method: method.saveReplenishmentPolicy,
        request,
        scope: key.organizationId,
      });
    }),
  };
};

export const createReplenishmentPolicyHandler = (runtime: IModuleRuntime, supportAudit: Interceptor): EngineRequestHandler => {
  const router = createServiceRouter(runtime.errors, supportAudit);
  router.service(ReplenishmentPolicyService, createReplenishmentPolicyService(runtime));
  return createContextFetchHandler(createPathDispatcher(router.handlers));
};
