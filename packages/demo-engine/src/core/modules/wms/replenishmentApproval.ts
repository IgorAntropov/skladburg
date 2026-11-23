import type { Money } from '@skladburg/contracts/common/v1/money';
import type {
  ApproveReplenishmentProposalRequest,
  ApproveReplenishmentProposalResponse,
} from '@skladburg/contracts/wms/v1/replenishment_proposal';

import {
  create,
  equals,
} from '@bufbuild/protobuf';
import { DeliveryMethod } from '@skladburg/contracts/catalog/v1/showcase';
import { MoneySchema } from '@skladburg/contracts/common/v1/money';
import {
  DealSource,
  DraftDealLineSchema,
} from '@skladburg/contracts/deal/v1/deal';
import { DealChange } from '@skladburg/contracts/deal/v1/deal_events';
import { DealNotice } from '@skladburg/contracts/notification/v1/notification';
import {
  ApproveReplenishmentProposalResponseSchema,
  ReplenishmentProposalService,
  ReplenishmentProposalState,
} from '@skladburg/contracts/wms/v1/replenishment_proposal';

import type { PermissionCallerValue } from '../../access/index';
import type { IDomainErrors } from '../../errors/index';
import type { IStateTransaction } from '../../state/index';
import type { DealAvailabilityValue } from '../deals/dealCatalog';
import type { IModuleRuntime } from '../moduleRuntime';

import { resolvePermissionGrants } from '../../access/permissionGrants';
import { enforcePermissionAmountLimit } from '../../access/permissionLimit';
import { prepareDealSubmission } from '../deals/dealCatalog';
import { writeUserDealTransition } from '../deals/dealCommand';
import { prepareDealDraft } from '../deals/dealDraft';
import { dealMachine } from '../deals/dealMachine';
import { rub } from '../deals/dealRules';
import { createOutboundAvailability } from './outboundAvailability';
import {
  authorizeReplenishmentPair,
  enforceReplenishmentPermission,
} from './replenishmentAccess';
import {
  readReplenishmentReceiptDeal,
  replenishmentApprovalReceiptId,
} from './replenishmentApprovalRecords';
import { replenishmentPolicyRecordId } from './replenishmentPolicyRecords';
import { calculateReplenishmentProposal } from './replenishmentProposal';

const termsChanged = (errors: IDomainErrors): ReturnType<IDomainErrors['validationFailed']> =>
  errors.validationFailed([{ fieldPath: 'calculation_token', ruleId: 'replenishment.terms_changed' }]);

const enforceApprovalAmounts = (
  transaction: IStateTransaction,
  errors: IDomainErrors,
  caller: PermissionCallerValue,
  expectedTotal: Money,
  total: Money,
  goods: Money,
): void => {
  if (caller.admission.kind !== 'membership') {
    throw errors.permissionDenied('auto_order_approve');
  }
  if (!equals(MoneySchema, expectedTotal, total)) {
    throw termsChanged(errors);
  }
  const grants = resolvePermissionGrants(transaction, caller.admission.membership);
  enforcePermissionAmountLimit(grants, 'auto_order_approve', total, errors);
  enforcePermissionAmountLimit(grants, 'deal_approve', goods, errors);
};

export const approveReplenishmentProposal = (
  runtime: IModuleRuntime,
  request: ApproveReplenishmentProposalRequest,
  headers: Headers,
): Promise<ApproveReplenishmentProposalResponse> => runtime.command((transaction) => {
  const { errors, guard, idempotency } = runtime;
  const { approveReplenishmentProposal: method } = ReplenishmentProposalService.method;
  const caller = guard.guardPermissionCall(transaction, method, request, headers);
  for (const permission of ['auto_order_view', 'marketplace_view', 'deal_create', 'deal_view', 'deal_approve'] as const) {
    enforceReplenishmentPermission(errors, caller, permission, undefined);
  }
  enforceReplenishmentPermission(errors, caller, 'inventory_view', request.warehouseId);
  const { product, warehouse } = authorizeReplenishmentPair(transaction, errors, caller, 'auto_order_approve', request);
  const { expectedTotal } = request;
  if (expectedTotal === undefined) {
    throw errors.internal();
  }
  const key = { organizationId: caller.organizationId, productId: product.id, warehouseId: warehouse.id };
  const pairKey = replenishmentPolicyRecordId(key);
  const receiptId = replenishmentApprovalReceiptId(pairKey, request.calculationToken);
  const receipt = transaction.get('replenishmentApprovalReceipts', receiptId);
  if (receipt !== undefined) {
    readReplenishmentReceiptDeal(transaction, errors, key, receipt);
    enforceApprovalAmounts(transaction, errors, caller, expectedTotal, rub(receipt.totalMinor), rub(receipt.goodsMinor));
  }

  return idempotency.run(transaction, {
    handler: () => {
      if (receipt !== undefined) {
        return create(ApproveReplenishmentProposalResponseSchema, { dealId: receipt.dealId });
      }
      const transactionRuntime: IModuleRuntime = { ...runtime, getWorldTimeMs: () => transaction.worldTimeMs, read: transaction };
      const { latestSequence, proposal, shipFromWarehouseId } = calculateReplenishmentProposal(transactionRuntime, warehouse, product);
      const { offer } = proposal;
      const quote = offer?.quote;
      if (proposal.state !== ReplenishmentProposalState.READY || proposal.calculationToken !== request.calculationToken
        || shipFromWarehouseId === undefined || quote?.method !== DeliveryMethod.SUPPLIER || quote.etaDate === undefined
        || quote.total === undefined || quote.goodsTotal === undefined || quote.deliveryPrice === undefined || quote.unitPrice === undefined
        || offer === undefined) {
        throw termsChanged(errors);
      }
      enforceApprovalAmounts(transaction, errors, caller, expectedTotal, quote.total, quote.goodsTotal);
      const dealId = runtime.random.uuid();
      const sequence = latestSequence + 1;
      if (transaction.get('deals', dealId) !== undefined || !Number.isSafeInteger(sequence)) {
        throw errors.unavailable();
      }
      const availability = createOutboundAvailability(transactionRuntime, transaction);
      const availabilityFor: DealAvailabilityValue = () => listing =>
        availability(listing).filter(entry => entry.warehouseId === shipFromWarehouseId);
      const draft = prepareDealDraft(transactionRuntime, transaction, key.organizationId, {
        dealId,
        desiredDate: quote.etaDate,
        lines: [create(DraftDealLineSchema, { listingId: offer.listingId, quantity: quote.quantity })],
        shipFromCityId: quote.shipFromCityId,
        shipToWarehouseId: warehouse.id,
        supplierOrganizationId: offer.supplierOrganizationId,
      }, availabilityFor);
      draft.source = DealSource.AUTO_ORDER;
      draft.shipFromWarehouseId = shipFromWarehouseId;
      const linePrice = draft.lines[0]?.price;
      if (draft.goodsTotal === undefined || draft.deliveryTotal === undefined || linePrice === undefined
        || !equals(MoneySchema, draft.goodsTotal, quote.goodsTotal) || !equals(MoneySchema, draft.deliveryTotal, quote.deliveryPrice)
        || !equals(MoneySchema, linePrice, quote.unitPrice)) {
        throw termsChanged(errors);
      }
      const submitted = prepareDealSubmission(transactionRuntime, transaction, caller, draft, quote.goodsTotal, availabilityFor);
      const { status } = dealMachine.requireTransition(errors, 'submitDeal', draft, draft.version);
      writeUserDealTransition(transactionRuntime, transaction, caller, draft, submitted, {
        change: DealChange.STATUS, notice: DealNotice.RECEIVED, reason: '', status,
      });
      transaction.put('replenishmentApprovalReceipts', {
        dealId, goodsMinor: quote.goodsTotal.amountMinor, id: receiptId, pairKey, sequence, totalMinor: quote.total.amountMinor,
      });
      return create(ApproveReplenishmentProposalResponseSchema, { dealId });
    },
    idempotencyKey: request.idempotencyKey,
    method,
    request,
    scope: key.organizationId,
  });
});
