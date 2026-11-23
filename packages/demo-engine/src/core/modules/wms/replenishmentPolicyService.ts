import type {
  Interceptor,
  ServiceImpl,
} from '@connectrpc/connect';

import {
  create,
  equals,
  toBinary,
} from '@bufbuild/protobuf';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import { organizationChannel } from '@skladburg/contracts/runtime';
import {
  GetReplenishmentPolicyResponseSchema,
  ReplenishmentPolicySchema,
  ReplenishmentPolicyService,
  type ReplenishmentPolicySettings,
  ReplenishmentPolicySettingsSchema,
  SaveReplenishmentPolicyResponseSchema,
} from '@skladburg/contracts/wms/v1/replenishment_policy';
import { ReplenishmentPolicyChangedSchema } from '@skladburg/contracts/wms/v1/replenishment_policy_events';

import type {
  IDomainErrors,
  ViolationValue,
} from '../../errors/index';
import type { EngineRequestHandler } from '../../router/engineRouter';
import type { IStateReader } from '../../state/index';
import type { IModuleRuntime } from '../moduleRuntime';

import {
  createContextFetchHandler,
  createPathDispatcher,
  createServiceRouter,
} from '../../router/engineRouter';
import { SUPPORTED_CURRENCY_CODE } from '../catalog/catalogRules';
import { authorizeReplenishmentPair } from './replenishmentAccess';
import {
  MAX_POLICY_VERSION,
  readReplenishmentCounterparty,
  readReplenishmentPolicy,
  replenishmentPolicyRecordId,
} from './replenishmentPolicyRecords';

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
    && readReplenishmentCounterparty(reader, organizationId, preferredSupplierOrganizationId, ProfileKind.SUPPLIER) === undefined) {
    violations.push({ fieldPath: 'settings.preferred_supplier_organization_id', ruleId: 'replenishment.counterparty_unavailable' });
  }
  if (preferredCarrierOrganizationId !== undefined
    && readReplenishmentCounterparty(reader, organizationId, preferredCarrierOrganizationId, ProfileKind.CARRIER) === undefined) {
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
      const { product, warehouse } = authorizeReplenishmentPair(read, errors, caller, 'auto_order_view', request);
      const key = { organizationId: caller.organizationId, productId: product.id, warehouseId: warehouse.id };
      return create(GetReplenishmentPolicyResponseSchema, { policy: readReplenishmentPolicy(read, errors, key) });
    },
    saveReplenishmentPolicy: (request, context) => command((transaction) => {
      const caller = guard.guardPermissionCall(transaction, method.saveReplenishmentPolicy, request, context.requestHeader);
      const { product, warehouse } = authorizeReplenishmentPair(transaction, errors, caller, 'auto_order_manage', request);
      const key = { organizationId: caller.organizationId, productId: product.id, warehouseId: warehouse.id };
      return idempotency.run(transaction, {
        handler: () => {
          const current = readReplenishmentPolicy(transaction, errors, key);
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
            id: replenishmentPolicyRecordId(key),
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
