import type { ServiceImpl } from '@connectrpc/connect';

import {
  clone,
  create,
} from '@bufbuild/protobuf';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import {
  CreateDealDraftResponseSchema,
  DealSchema,
  DealService,
  DealSource,
  UpdateDealDraftResponseSchema,
} from '@skladburg/contracts/deal/v1/deal';
import { DealChange } from '@skladburg/contracts/deal/v1/deal_events';

import type { IModuleRuntime } from '../moduleRuntime';
import type { DealAvailabilityValue } from './dealCatalog';

import { runDealCommand } from './dealCommand';
import {
  prepareDealDraft,
  prepareDraftTerms,
} from './dealDraft';
import { publishDealEffects } from './dealEffects';

export const createDealDraftHandlers = (
  runtime: IModuleRuntime,
  availabilityFor: DealAvailabilityValue | undefined,
): Pick<ServiceImpl<typeof DealService>, 'createDealDraft' | 'updateDealDraft'> => ({
  createDealDraft: (request, context) => runtime.command((transaction) => {
    const caller = runtime.guard.guardPermissionCall(transaction, DealService.method.createDealDraft, request, context.requestHeader);
    if (caller.admission.kind !== 'membership') {
      throw runtime.errors.permissionDenied('deal_create');
    }
    return runtime.idempotency.run(transaction, {
      handler: () => {
        const existing = transaction.get('deals', request.dealId);
        if (existing?.customerOrganizationId === caller.organizationId) {
          throw runtime.errors.versionConflict(EntityKind.DEAL, existing.version);
        }
        if (existing !== undefined || request.expectedVersion !== 0) {
          throw runtime.errors.notFound(EntityKind.DEAL);
        }
        const deal = prepareDealDraft(runtime, transaction, caller.organizationId, request, availabilityFor);
        deal.source = DealSource.MANUAL;
        transaction.put('deals', deal);
        publishDealEffects(runtime, transaction, deal, undefined, DealChange.LINES, caller.organizationId);
        return create(CreateDealDraftResponseSchema, { deal });
      },
      idempotencyKey: request.idempotencyKey,
      method: DealService.method.createDealDraft,
      request,
      scope: caller.organizationId,
    });
  }),
  updateDealDraft: (request, context) => runDealCommand(runtime, {
    command: 'updateDealDraft',
    handle: (transaction, _caller, deal) => {
      const next = clone(DealSchema, deal);
      next.isUrgent = request.isUrgent ?? deal.isUrgent;
      next.shipFromCityId = request.shipFromCityId;
      next.shipToWarehouseId = request.shipToWarehouseId;
      next.desiredDate = request.desiredDate;
      return { ...next, ...prepareDraftTerms(runtime, transaction, next, request.lines, deal.lines, availabilityFor) };
    },
    headers: context.requestHeader,
    method: DealService.method.updateDealDraft,
    notice: undefined,
    request,
    response: deal => create(UpdateDealDraftResponseSchema, { deal }),
  }),
});
