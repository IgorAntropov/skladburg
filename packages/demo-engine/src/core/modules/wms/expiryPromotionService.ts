import type {
  Interceptor,
  ServiceImpl,
} from '@connectrpc/connect';

import { create } from '@bufbuild/protobuf';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import {
  ListWarehouseExpiryPromotionsResponseSchema,
  WarehouseExpiryPromotionService,
} from '@skladburg/contracts/wms/v1/expiry_promotion';

import type { EngineRequestHandler } from '../../router/engineRouter';
import type { IModuleRuntime } from '../moduleRuntime';

import { isWarehouseInScope } from '../../access/permissionScope';
import { toCalendarDate } from '../../calendar/index';
import {
  createContextFetchHandler,
  createPathDispatcher,
  createServiceRouter,
} from '../../router/engineRouter';
import { isProfileVerified } from '../../visibility/organizationVisibility';
import { paginate } from '../pagination';
import { projectExpiryPromotionRisks } from './expiryPromotion';

export const createWarehouseExpiryPromotionService = (runtime: IModuleRuntime): ServiceImpl<typeof WarehouseExpiryPromotionService> => ({
  listWarehouseExpiryPromotions: (request, context) => {
    const { errors, guard, read } = runtime;
    const { warehouseId } = request;
    const { listWarehouseExpiryPromotions } = WarehouseExpiryPromotionService.method;
    const caller = guard.guardPermissionCall(read, listWarehouseExpiryPromotions, request, context.requestHeader);
    const { organizationId } = caller;
    const organization = read.get('organizations', organizationId);
    if (caller.admission.kind !== 'membership' || organization === undefined || !isProfileVerified(organization, ProfileKind.SUPPLIER)) {
      throw errors.permissionDenied('promotion_view');
    }
    for (const permission of ['warehouse_view', 'inventory_view']) {
      if (!caller.permissions.some(grant => grant.permission === permission && isWarehouseInScope(grant, warehouseId))) {
        throw errors.permissionDenied(permission, warehouseId);
      }
    }
    const warehouse = read.get('warehouses', warehouseId);
    if (warehouse?.tenantId !== organizationId) {
      throw errors.notFound(EntityKind.WAREHOUSE);
    }

    const nowMs = runtime.getWorldTimeMs();
    const { isWmsEnabled, timeZone } = warehouse;
    const localDate = toCalendarDate(nowMs, timeZone);
    const risks = isWmsEnabled ? projectExpiryPromotionRisks(runtime, warehouse, localDate, nowMs) : [];
    const { items, page } = paginate(risks, risk => risk.batchId, request.page, errors);
    return create(ListWarehouseExpiryPromotionsResponseSchema, { isWmsEnabled, items, localDate, page, timeZone, warehouseId });
  },
});

export const createWarehouseExpiryPromotionHandler = (runtime: IModuleRuntime, supportAudit: Interceptor): EngineRequestHandler => {
  const router = createServiceRouter(runtime.errors, supportAudit);
  router.service(WarehouseExpiryPromotionService, createWarehouseExpiryPromotionService(runtime));
  return createContextFetchHandler(createPathDispatcher(router.handlers));
};
