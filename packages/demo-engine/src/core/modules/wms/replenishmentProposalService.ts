import type {
  Interceptor,
  ServiceImpl,
} from '@connectrpc/connect';

import { create } from '@bufbuild/protobuf';
import {
  GetReplenishmentProposalResponseSchema,
  ReplenishmentProposalService,
} from '@skladburg/contracts/wms/v1/replenishment_proposal';

import type { EngineRequestHandler } from '../../router/engineRouter';
import type { IModuleRuntime } from '../moduleRuntime';

import {
  createContextFetchHandler,
  createPathDispatcher,
  createServiceRouter,
} from '../../router/engineRouter';
import {
  authorizeReplenishmentPair,
  enforceReplenishmentPermission,
} from './replenishmentAccess';
import { projectReplenishmentProposal } from './replenishmentProposal';

export const createReplenishmentProposalService = (runtime: IModuleRuntime): ServiceImpl<typeof ReplenishmentProposalService> => ({
  getReplenishmentProposal: (request, context) => {
    const { errors, guard, read } = runtime;
    const { getReplenishmentProposal } = ReplenishmentProposalService.method;
    const caller = guard.guardPermissionCall(read, getReplenishmentProposal, request, context.requestHeader);
    enforceReplenishmentPermission(errors, caller, 'marketplace_view', undefined);
    enforceReplenishmentPermission(errors, caller, 'inventory_view', request.warehouseId);
    const { product, warehouse } = authorizeReplenishmentPair(read, errors, caller, 'auto_order_view', request);
    return create(GetReplenishmentProposalResponseSchema, { proposal: projectReplenishmentProposal(runtime, warehouse, product) });
  },
});

export const createReplenishmentProposalHandler = (runtime: IModuleRuntime, supportAudit: Interceptor): EngineRequestHandler => {
  const router = createServiceRouter(runtime.errors, supportAudit);
  router.service(ReplenishmentProposalService, createReplenishmentProposalService(runtime));
  return createContextFetchHandler(createPathDispatcher(router.handlers));
};
