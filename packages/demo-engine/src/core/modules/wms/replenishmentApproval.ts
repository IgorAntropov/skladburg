import type { CalendarDate } from '@skladburg/contracts/common/v1/date';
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
import type { ReplenishmentPolicyKeyValue } from './replenishmentPolicyRecords';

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
  enforceReplenishmentSendPermissions,
} from './replenishmentAccess';
import {
  readReplenishmentReceiptDeal,
  replenishmentApprovalReceiptId,
} from './replenishmentApprovalRecords';
import { replenishmentPolicyRecordId } from './replenishmentPolicyRecords';
import { calculateReplenishmentProposal } from './replenishmentProposal';

interface ReplenishmentApprovalTermsValue {
  calculationToken: string;
  deliveryPrice: Money;
  desiredDate: CalendarDate;
  goodsTotal: Money;
  listingId: string;
  quantity: bigint;
  sequence: number;
  shipFromCityId: string;
  shipFromWarehouseId: string;
  supplierOrganizationId: string;
  total: Money;
  unitPrice: Money;
}

const termsChanged = (errors: IDomainErrors): ReturnType<IDomainErrors['validationFailed']> =>
  errors.validationFailed([{ fieldPath: 'calculation_token', ruleId: 'replenishment.terms_changed' }]);

export const enforceReplenishmentApprovalAmounts = (
  transaction: IStateTransaction,
  errors: IDomainErrors,
  caller: PermissionCallerValue,
  total: Money,
  goods: Money,
): void => {
  if (caller.admission.kind !== 'membership') {
    throw errors.permissionDenied('auto_order_approve');
  }
  const grants = resolvePermissionGrants(transaction, caller.admission.membership);
  enforcePermissionAmountLimit(grants, 'auto_order_approve', total, errors);
  enforcePermissionAmountLimit(grants, 'deal_approve', goods, errors);
};

export const readReplenishmentApprovalTerms = (
  calculation: ReturnType<typeof calculateReplenishmentProposal>,
): ReplenishmentApprovalTermsValue | undefined => {
  const { latestSequence, proposal, shipFromWarehouseId } = calculation;
  const { offer } = proposal;
  const quote = offer?.quote;
  if (proposal.state !== ReplenishmentProposalState.READY || shipFromWarehouseId === undefined
    || quote?.method !== DeliveryMethod.SUPPLIER || quote.etaDate === undefined || quote.total === undefined
    || quote.goodsTotal === undefined
    || quote.deliveryPrice === undefined || quote.unitPrice === undefined || offer === undefined) {
    return undefined;
  }
  return {
    calculationToken: proposal.calculationToken,
    deliveryPrice: quote.deliveryPrice,
    desiredDate: quote.etaDate,
    goodsTotal: quote.goodsTotal,
    listingId: offer.listingId,
    quantity: quote.quantity,
    sequence: latestSequence + 1,
    shipFromCityId: quote.shipFromCityId,
    shipFromWarehouseId,
    supplierOrganizationId: offer.supplierOrganizationId,
    total: quote.total,
    unitPrice: quote.unitPrice,
  };
};

export const submitReplenishmentOrder = (
  runtime: IModuleRuntime,
  transaction: IStateTransaction,
  caller: PermissionCallerValue,
  key: ReplenishmentPolicyKeyValue,
  terms: ReplenishmentApprovalTermsValue,
  autoApprovalPolicyVersion: bigint | undefined,
): string => {
  const { errors } = runtime;
  enforceReplenishmentApprovalAmounts(transaction, errors, caller, terms.total, terms.goodsTotal);
  const dealId = runtime.random.uuid();
  if (transaction.get('deals', dealId) !== undefined || !Number.isSafeInteger(terms.sequence)) {
    throw errors.unavailable();
  }
  const availability = createOutboundAvailability(runtime, transaction);
  const availabilityFor: DealAvailabilityValue = () => listing =>
    availability(listing).filter(entry => entry.warehouseId === terms.shipFromWarehouseId);
  const draft = prepareDealDraft(runtime, transaction, key.organizationId, {
    dealId,
    desiredDate: terms.desiredDate,
    lines: [create(DraftDealLineSchema, { listingId: terms.listingId, quantity: terms.quantity })],
    shipFromCityId: terms.shipFromCityId,
    shipToWarehouseId: key.warehouseId,
    supplierOrganizationId: terms.supplierOrganizationId,
  }, availabilityFor);
  draft.source = DealSource.AUTO_ORDER;
  draft.shipFromWarehouseId = terms.shipFromWarehouseId;
  const linePrice = draft.lines[0]?.price;
  if (draft.goodsTotal === undefined || draft.deliveryTotal === undefined || linePrice === undefined
    || !equals(MoneySchema, draft.goodsTotal, terms.goodsTotal) || !equals(MoneySchema, draft.deliveryTotal, terms.deliveryPrice)
    || !equals(MoneySchema, linePrice, terms.unitPrice)) {
    throw termsChanged(errors);
  }
  const submitted = prepareDealSubmission(runtime, transaction, caller, draft, terms.goodsTotal, availabilityFor);
  const { status } = dealMachine.requireTransition(errors, 'submitDeal', draft, draft.version);
  writeUserDealTransition(runtime, transaction, caller, draft, submitted, {
    change: DealChange.STATUS, notice: DealNotice.RECEIVED, reason: '', status,
  });
  const pairKey = replenishmentPolicyRecordId(key);
  transaction.put('replenishmentApprovalReceipts', {
    autoApprovalPolicyVersion,
    dealId,
    goodsMinor: terms.goodsTotal.amountMinor,
    id: replenishmentApprovalReceiptId(pairKey, terms.calculationToken),
    pairKey,
    sequence: terms.sequence,
    totalMinor: terms.total.amountMinor,
  });
  return dealId;
};

export const approveReplenishmentProposal = (
  runtime: IModuleRuntime,
  request: ApproveReplenishmentProposalRequest,
  headers: Headers,
): Promise<ApproveReplenishmentProposalResponse> => runtime.command((transaction) => {
  const { errors, guard, idempotency } = runtime;
  const { approveReplenishmentProposal: method } = ReplenishmentProposalService.method;
  const caller = guard.guardPermissionCall(transaction, method, request, headers);
  enforceReplenishmentSendPermissions(errors, caller, request.warehouseId);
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
    const total = rub(receipt.totalMinor);
    if (!equals(MoneySchema, expectedTotal, total)) {
      throw termsChanged(errors);
    }
    enforceReplenishmentApprovalAmounts(transaction, errors, caller, total, rub(receipt.goodsMinor));
  }

  return idempotency.run(transaction, {
    handler: () => {
      if (receipt !== undefined) {
        return create(ApproveReplenishmentProposalResponseSchema, { dealId: receipt.dealId });
      }
      const transactionRuntime: IModuleRuntime = { ...runtime, getWorldTimeMs: () => transaction.worldTimeMs, read: transaction };
      const terms = readReplenishmentApprovalTerms(calculateReplenishmentProposal(transactionRuntime, warehouse, product));
      if (terms?.calculationToken !== request.calculationToken || !equals(MoneySchema, expectedTotal, terms.total)) {
        throw termsChanged(errors);
      }
      const dealId = submitReplenishmentOrder(transactionRuntime, transaction, caller, key, terms, undefined);
      return create(ApproveReplenishmentProposalResponseSchema, { dealId });
    },
    idempotencyKey: request.idempotencyKey,
    method,
    request,
    scope: key.organizationId,
  });
});
