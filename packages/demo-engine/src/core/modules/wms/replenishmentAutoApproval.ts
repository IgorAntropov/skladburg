import type { Money } from '@skladburg/contracts/common/v1/money';

import {
  ErrorCode,
  ErrorDetailSchema,
} from '@skladburg/contracts/common/v1/error';
import { ReplenishmentAutoApprovalReason } from '@skladburg/contracts/wms/v1/replenishment_policy';
import { ReplenishmentSupplierSource } from '@skladburg/contracts/wms/v1/replenishment_proposal';

import type { IModuleRuntime } from '../moduleRuntime';
import type { ReplenishmentPolicyKeyValue } from './replenishmentPolicyRecords';

import {
  readReplenishmentApprovalTerms,
  submitReplenishmentOrder,
} from './replenishmentApproval';
import { readReplenishmentAutoApproval } from './replenishmentAutoApprovalRecords';
import {
  publishReplenishmentPolicyChanged,
  readReplenishmentPolicy,
} from './replenishmentPolicyRecords';
import { calculateReplenishmentProposal } from './replenishmentProposal';

const isMoneyWithin = (requested: Money, limit: Money): boolean =>
  requested.currencyCode === limit.currencyCode && requested.amountMinor <= limit.amountMinor;

export const runReplenishmentAutoApproval = async (runtime: IModuleRuntime, key: ReplenishmentPolicyKeyValue): Promise<void> => {
  const { errors } = runtime;
  try {
    await runtime.command((transaction) => {
      const policy = readReplenishmentPolicy(transaction, errors, key);
      const limit = policy?.settings?.autoApprovalLimit;
      if (policy === undefined || limit === undefined || limit.amountMinor <= 0n) {
        return;
      }
      const warehouse = transaction.get('warehouses', key.warehouseId);
      const product = transaction.get('products', key.productId);
      if (warehouse?.tenantId !== key.organizationId || product?.tenantId !== key.organizationId) {
        return;
      }
      const { autoApprovalReason, caller, delegation } = readReplenishmentAutoApproval(transaction, errors, policy);
      if (delegation === undefined) {
        return;
      }
      if (autoApprovalReason === ReplenishmentAutoApprovalReason.ACCESS_REVOKED && !delegation.isAccessRevoked) {
        transaction.put('replenishmentAutoApprovals', { ...delegation, isAccessRevoked: true });
        publishReplenishmentPolicyChanged(transaction, runtime.outbox, key.organizationId);
        return;
      }
      if (caller === undefined) {
        return;
      }
      const snapshot = { ...runtime, getWorldTimeMs: (): number => transaction.worldTimeMs, read: transaction };
      const calculation = calculateReplenishmentProposal(snapshot, warehouse, product);
      if (calculation.proposal.offer?.supplierSource === ReplenishmentSupplierSource.RANKED) {
        return;
      }
      const terms = readReplenishmentApprovalTerms(calculation);
      const budget = policy.settings?.orderBudget;
      if (terms === undefined || !isMoneyWithin(terms.total, limit) || (budget !== undefined && !isMoneyWithin(terms.total, budget))) {
        return;
      }
      submitReplenishmentOrder(snapshot, transaction, caller, key, terms, delegation.policyVersion);
    });
  }
  catch (error) {
    const code = errors.from(error).findDetails(ErrorDetailSchema)[0]?.code;
    if (code !== ErrorCode.LIMIT_EXCEEDED && code !== ErrorCode.VALIDATION_FAILED && code !== ErrorCode.NOT_FOUND) {
      throw error;
    }
  }
};
