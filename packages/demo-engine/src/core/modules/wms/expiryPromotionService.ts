import type {
  Interceptor,
  ServiceImpl,
} from '@connectrpc/connect';

import { create } from '@bufbuild/protobuf';
import {
  ListWarehouseExpiryPromotionsResponseSchema,
  WarehouseExpiryPromotionService,
} from '@skladburg/contracts/wms/v1/expiry_promotion';

import type { EngineRequestHandler } from '../../router/engineRouter';
import type { IModuleRuntime } from '../moduleRuntime';

import { toCalendarDate } from '../../calendar/index';
import {
  createContextFetchHandler,
  createPathDispatcher,
  createServiceRouter,
} from '../../router/engineRouter';
import { paginate } from '../pagination';
import { projectExpiryPromotionRisks } from './expiryPromotion';
import { authorizeSupplierPromotionWarehouse } from './expiryPromotionAccess';
import {
  decideExpiryPromotion,
  readPromotionDecision,
  readPromotionForBatch,
} from './expiryPromotionDecision';
import {
  getExpiryPromotion,
  orderExpiryPromotion,
} from './expiryPromotionOrder';

export const createWarehouseExpiryPromotionService = (runtime: IModuleRuntime): ServiceImpl<typeof WarehouseExpiryPromotionService> => ({
  decideExpiryPromotion: (request, context) => decideExpiryPromotion(runtime, request, context.requestHeader),
  getExpiryPromotion: (request, context) => getExpiryPromotion(runtime, request, context.requestHeader),
  listWarehouseExpiryPromotions: (request, context) => {
    const { errors, guard, read } = runtime;
    const { warehouseId } = request;
    const { listWarehouseExpiryPromotions } = WarehouseExpiryPromotionService.method;
    const caller = guard.guardPermissionCall(read, listWarehouseExpiryPromotions, request, context.requestHeader);
    const warehouse = authorizeSupplierPromotionWarehouse(read, errors, caller, warehouseId, 'promotion_view');

    const nowMs = runtime.getWorldTimeMs();
    const { isWmsEnabled, timeZone } = warehouse;
    const localDate = toCalendarDate(nowMs, timeZone);
    const risks = isWmsEnabled ? projectExpiryPromotionRisks(runtime, warehouse, localDate, nowMs) : [];
    const { items, page } = paginate(risks, risk => risk.batchId, request.page, errors);
    for (const item of items) {
      const promotion = readPromotionForBatch(read, warehouse.id, item.batchId);
      if (promotion !== undefined) {
        item.decision = readPromotionDecision(promotion);
        item.decisionVersion = 1n;
        if (item.offer?.proposalToken !== promotion.proposalToken) {
          item.offer = undefined;
        }
      }
    }
    return create(ListWarehouseExpiryPromotionsResponseSchema, { isWmsEnabled, items, localDate, page, timeZone, warehouseId });
  },
  orderExpiryPromotion: (request, context) => orderExpiryPromotion(runtime, request, context.requestHeader),
});

export const createWarehouseExpiryPromotionHandler = (runtime: IModuleRuntime, supportAudit: Interceptor): EngineRequestHandler => {
  const router = createServiceRouter(runtime.errors, supportAudit);
  router.service(WarehouseExpiryPromotionService, createWarehouseExpiryPromotionService(runtime));
  return createContextFetchHandler(createPathDispatcher(router.handlers));
};
