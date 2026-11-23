import type {
  Interceptor,
  ServiceImpl,
} from '@connectrpc/connect';

import {
  create,
  equals,
} from '@bufbuild/protobuf';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import {
  GetReplenishmentPolicyResponseSchema,
  ReplenishmentAutoApprovalStatus,
  ReplenishmentPolicySchema,
  ReplenishmentPolicyService,
  type ReplenishmentPolicySettings,
  ReplenishmentPolicySettingsSchema,
  SaveReplenishmentPolicyResponseSchema,
  SetReplenishmentAutoApprovalResponseSchema,
} from '@skladburg/contracts/wms/v1/replenishment_policy';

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
import {
  authorizeReplenishmentPair,
  enforceReplenishmentSendPermissions,
} from './replenishmentAccess';
import {
  projectReplenishmentPolicy,
  readReplenishmentAutoApproval,
} from './replenishmentAutoApprovalRecords';
import {
  MAX_POLICY_VERSION,
  publishReplenishmentPolicyChanged,
  readReplenishmentCounterparty,
  readReplenishmentPolicy,
  replenishmentPolicyRecordId,
  writeReplenishmentPolicy,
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
      const policy = readReplenishmentPolicy(read, errors, key);
      return create(GetReplenishmentPolicyResponseSchema, {
        policy: policy === undefined ? undefined : projectReplenishmentPolicy(read, errors, policy),
      });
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
            return create(SaveReplenishmentPolicyResponseSchema, { policy: projectReplenishmentPolicy(transaction, errors, current) });
          }
          if (version >= MAX_POLICY_VERSION) {
            throw errors.unavailable();
          }
          const policy = create(ReplenishmentPolicySchema, { ...key, settings, version: version + 1n });
          writeReplenishmentPolicy(transaction, policy);
          publishReplenishmentPolicyChanged(transaction, outbox, key.organizationId);
          return create(SaveReplenishmentPolicyResponseSchema, { policy: projectReplenishmentPolicy(transaction, errors, policy) });
        },
        idempotencyKey: request.idempotencyKey,
        method: method.saveReplenishmentPolicy,
        request,
        scope: key.organizationId,
      });
    }),
    setReplenishmentAutoApproval: (request, context) => command((transaction) => {
      const caller = guard.guardPermissionCall(transaction, method.setReplenishmentAutoApproval, request, context.requestHeader);
      const { product, warehouse } = authorizeReplenishmentPair(transaction, errors, caller, 'auto_order_manage', request);
      if (caller.admission.kind !== 'membership' || request.isEnabled === undefined) {
        throw errors.internal();
      }
      const { membership } = caller.admission;
      const { isEnabled } = request;
      if (isEnabled) {
        enforceReplenishmentSendPermissions(errors, caller, warehouse.id);
      }
      const key = { organizationId: caller.organizationId, productId: product.id, warehouseId: warehouse.id };
      return idempotency.run(transaction, {
        handler: () => {
          const policy = readReplenishmentPolicy(transaction, errors, key);
          if (policy === undefined || request.expectedVersion !== policy.version) {
            throw errors.versionConflict(EntityKind.WAREHOUSE, Number(policy?.version ?? 0n));
          }
          if (isEnabled && (policy.settings?.autoApprovalLimit?.amountMinor ?? 0n) <= 0n) {
            throw errors.validationFailed([{ fieldPath: 'is_enabled', ruleId: 'replenishment.auto_approval_requires_limit' }]);
          }
          const { autoApprovalStatus } = readReplenishmentAutoApproval(transaction, errors, policy);
          const target = isEnabled ? ReplenishmentAutoApprovalStatus.ENABLED : ReplenishmentAutoApprovalStatus.OFF;
          if (autoApprovalStatus === target) {
            return create(SetReplenishmentAutoApprovalResponseSchema, { policy: projectReplenishmentPolicy(transaction, errors, policy) });
          }
          if (policy.version >= MAX_POLICY_VERSION) {
            throw errors.unavailable();
          }
          const version = policy.version + 1n;
          const id = replenishmentPolicyRecordId(key);
          if (isEnabled) {
            transaction.put('replenishmentAutoApprovals', {
              enabledAtMs: transaction.worldTimeMs, id, isAccessRevoked: false, membershipId: membership.id, policyVersion: version,
            });
          }
          else {
            transaction.delete('replenishmentAutoApprovals', id);
          }
          const updated = { ...policy, version };
          writeReplenishmentPolicy(transaction, updated);
          publishReplenishmentPolicyChanged(transaction, outbox, key.organizationId);
          return create(SetReplenishmentAutoApprovalResponseSchema, { policy: projectReplenishmentPolicy(transaction, errors, updated) });
        },
        idempotencyKey: request.idempotencyKey,
        method: method.setReplenishmentAutoApproval,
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
