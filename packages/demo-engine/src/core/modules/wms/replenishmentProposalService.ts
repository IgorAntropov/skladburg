import type {
  Interceptor,
  ServiceImpl,
} from '@connectrpc/connect';

import { create } from '@bufbuild/protobuf';
import {
  GetReplenishmentProposalResponseSchema,
  ReplenishmentApprovalMode,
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
  hasReplenishmentPermission,
} from './replenishmentAccess';
import { calculateReplenishmentProposal } from './replenishmentProposal';

export const createReplenishmentProposalService = (runtime: IModuleRuntime): ServiceImpl<typeof ReplenishmentProposalService> => ({
  approveReplenishmentProposal: async (request, context) =>
    (await import('./replenishmentApproval')).approveReplenishmentProposal(runtime, request, context.requestHeader),
  getReplenishmentProposal: (request, context) => {
    const { errors, guard, read } = runtime;
    const { getReplenishmentProposal } = ReplenishmentProposalService.method;
    const caller = guard.guardPermissionCall(read, getReplenishmentProposal, request, context.requestHeader);
    enforceReplenishmentPermission(errors, caller, 'marketplace_view', undefined);
    enforceReplenishmentPermission(errors, caller, 'inventory_view', request.warehouseId);
    const { product, warehouse } = authorizeReplenishmentPair(read, errors, caller, 'auto_order_view', request);
    const { activeDealId, approvalMode, proposal } = calculateReplenishmentProposal(runtime, warehouse, product);
    const canViewDeal = hasReplenishmentPermission(caller, 'deal_view', undefined);
    return create(GetReplenishmentProposalResponseSchema, {
      proposal: {
        ...proposal,
        activeDealId: canViewDeal ? activeDealId : undefined,
        approvalMode: (canViewDeal ? approvalMode : undefined) ?? ReplenishmentApprovalMode.UNSPECIFIED,
      },
    });
  },
});

export const createReplenishmentProposalHandler = (runtime: IModuleRuntime, supportAudit: Interceptor): EngineRequestHandler => {
  const router = createServiceRouter(runtime.errors, supportAudit);
  router.service(ReplenishmentProposalService, createReplenishmentProposalService(runtime));
  return createContextFetchHandler(createPathDispatcher(router.handlers));
};
