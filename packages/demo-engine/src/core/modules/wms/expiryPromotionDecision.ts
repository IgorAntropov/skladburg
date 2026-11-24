import type {
  DecideExpiryPromotionRequest,
  DecideExpiryPromotionResponse,
} from '@skladburg/contracts/wms/v1/expiry_promotion';

import { create } from '@bufbuild/protobuf';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import { DealStatus } from '@skladburg/contracts/deal/v1/deal';
import {
  ExpiryPromotionAvailableParamsSchema,
  NotificationImportance,
  NotificationKind,
} from '@skladburg/contracts/notification/v1/notification';
import {
  DecideExpiryPromotionResponseSchema,
  ExpiryPromotionDecision,
  WarehouseExpiryPromotionService,
} from '@skladburg/contracts/wms/v1/expiry_promotion';

import type { IDomainErrors } from '../../errors/index';
import type { ExpiryPromotionRecordValue } from '../../state/expiryPromotionRecord';
import type {
  IStateReader,
  IStateTransaction,
} from '../../state/index';
import type { IModuleRuntime } from '../moduleRuntime';

import { resolveEffectivePermissions } from '../../access/index';
import {
  formatCalendarDateIso,
  toCalendarDate,
} from '../../calendar/index';
import { expiryPromotionBatchKey } from '../../state/expiryPromotionRecord';
import { compareIds } from '../../state/index';
import { projectExpiryPromotionRisks } from './expiryPromotion';
import {
  authorizeSupplierPromotionWarehouse,
  canViewExpiryPromotion,
} from './expiryPromotionAccess';
import { publishExpiryPromotionsChanged } from './expiryPromotionEvents';
import { quotePromotionForDestination } from './expiryPromotionPurchaseQuote';

export const readPromotionForBatch = (
  reader: IStateReader, warehouseId: string, batchId: string,
): ExpiryPromotionRecordValue | undefined => reader.listBy('expiryPromotions', 'batch', expiryPromotionBatchKey(warehouseId, batchId))[0];

export const readPromotionDecision = (promotion: ExpiryPromotionRecordValue): ExpiryPromotionDecision =>
  promotion.isApproved ? ExpiryPromotionDecision.APPROVED : ExpiryPromotionDecision.REJECTED;

export const failPromotionTermsChanged = (errors: IDomainErrors, fieldPath: 'deal_id' | 'proposal_token' | 'quote_token'): never => {
  throw errors.validationFailed([{ fieldPath, ruleId: 'promotion.terms_changed' }]);
};

const notifyPromotionDestinations = (
  runtime: IModuleRuntime, transaction: IStateTransaction, promotion: ExpiryPromotionRecordValue, productName: string,
): string[] => {
  const customerIds = new Set<string>();
  for (const deal of transaction.listBy('deals', 'supplierOrganizationId', promotion.supplierOrganizationId)) {
    if (deal.status === DealStatus.CLOSED && deal.lines.some(line => line.quantity > 0n
      && transaction.get('listings', line.listingId)?.productId === promotion.productId)) {
      customerIds.add(deal.customerOrganizationId);
    }
  }
  const recipientsByOrganization = new Map<string, Set<string>>();
  const destinationIds: string[] = [];
  for (const organizationId of [...customerIds].sort(compareIds)) {
    const warehouses = transaction.listBy('warehouses', 'tenantId', organizationId)
      .filter(destination => quotePromotionForDestination(runtime, transaction, promotion, destination,
        transaction.worldTimeMs) !== undefined)
      .sort((current, prev) => compareIds(current.id, prev.id));
    if (warehouses.length === 0) {
      continue;
    }
    destinationIds.push(...warehouses.map(warehouse => warehouse.id));
    const recipients = new Set<string>();
    for (const membership of transaction.listBy('memberships', 'organizationId', organizationId)) {
      const permissions = resolveEffectivePermissions(transaction, membership);
      if (warehouses.some(warehouse => canViewExpiryPromotion(permissions, warehouse.id))) {
        recipients.add(membership.userId);
      }
    }
    recipientsByOrganization.set(organizationId, recipients);
  }
  for (const [organizationId, recipients] of recipientsByOrganization) {
    if (recipients.size > 0) {
      runtime.notifier.post(transaction, {
        importance: NotificationImportance.NORMAL,
        kind: NotificationKind.EXPIRY_PROMOTION_AVAILABLE,
        links: [],
        organizationId,
        params: {
          case: 'expiryPromotionAvailable',
          value: create(ExpiryPromotionAvailableParamsSchema, { productName, promotionId: promotion.id }),
        },
        recipients: [...recipients].sort(compareIds),
      });
    }
  }
  return destinationIds;
};

export const decideExpiryPromotion = (
  runtime: IModuleRuntime, request: DecideExpiryPromotionRequest, headers: Headers,
): Promise<DecideExpiryPromotionResponse> => runtime.command((transaction) => {
  const { errors, guard, idempotency } = runtime;
  const { decideExpiryPromotion: method } = WarehouseExpiryPromotionService.method;
  const caller = guard.guardPermissionCall(transaction, method, request, headers);
  const { batchId, decision, expectedVersion, proposalToken, warehouseId } = request;
  const warehouse = authorizeSupplierPromotionWarehouse(transaction, errors, caller, warehouseId, 'promotion_edit');
  return idempotency.run(transaction, {
    handler: () => {
      const previous = readPromotionForBatch(transaction, warehouseId, batchId);
      if (previous !== undefined) {
        if (previous.proposalToken === proposalToken && readPromotionDecision(previous) === decision) {
          return create(DecideExpiryPromotionResponseSchema, { decision, decisionVersion: 1n });
        }
        throw errors.versionConflict(EntityKind.LISTING, 1);
      }
      if (expectedVersion !== 0n) {
        throw errors.versionConflict(EntityKind.LISTING, 0);
      }
      const nowMs = transaction.worldTimeMs;
      const today = toCalendarDate(nowMs, warehouse.timeZone);
      const risk = warehouse.isWmsEnabled && runtime.wmsOutboundWarehouseIds?.has(warehouse.id)
        ? projectExpiryPromotionRisks({ errors, read: transaction }, warehouse, today, nowMs).find(item => item.batchId === batchId)
        : undefined;
      const { expiresOn, offer, productId, productName } = risk ?? {};
      if (expiresOn === undefined || offer?.proposalToken !== proposalToken || offer.proposedPrice === undefined
        || offer.priceUnit === undefined || productId === undefined || productName === undefined) {
        return failPromotionTermsChanged(errors, 'proposal_token');
      }
      const promotion: ExpiryPromotionRecordValue = {
        batchId, dealId: '', destinationIds: [], expiryDate: formatCalendarDateIso(expiresOn), id: runtime.random.uuid(),
        isApproved: decision === ExpiryPromotionDecision.APPROVED, listingId: offer.listingId, orderToken: '',
        priceUnitQuantityBase: offer.priceUnit.baseQuantity, productId, proposalToken, quantityBase: offer.quantityBase,
        supplierOrganizationId: caller.organizationId, unitPriceMinor: offer.proposedPrice.amountMinor, warehouseId,
      };
      if (transaction.get('expiryPromotions', promotion.id) !== undefined) {
        throw errors.unavailable();
      }
      if (promotion.isApproved) {
        promotion.destinationIds = notifyPromotionDestinations(runtime, transaction, promotion, productName);
      }
      transaction.put('expiryPromotions', promotion);
      publishExpiryPromotionsChanged(transaction, runtime.outbox, promotion);
      return create(DecideExpiryPromotionResponseSchema, { decision, decisionVersion: 1n });
    },
    idempotencyKey: request.idempotencyKey,
    method,
    request,
    scope: caller.organizationId,
  });
});
