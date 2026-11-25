import type {
  Interceptor,
  ServiceImpl,
} from '@connectrpc/connect';

import { create } from '@bufbuild/protobuf';
import { createFetchHandler } from '@connectrpc/connect/protocol';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import {
  GetTransportRequestResponseSchema,
  ListTransportOffersResponseSchema,
  ListTransportRequestsResponseSchema,
  LogisticsService,
  TransportOfferCandidateSchema,
} from '@skladburg/contracts/logistics/v1/logistics';

import type { EngineRequestHandler } from '../../router/engineRouter';
import type { IModuleRuntime } from '../moduleRuntime';

import {
  createPathDispatcher,
  createServiceRouter,
} from '../../router/engineRouter';
import { compareIds } from '../../state/index';
import { paginate } from '../pagination';

export const createLogisticsService = (runtime: IModuleRuntime): ServiceImpl<typeof LogisticsService> => {
  const { errors, getWorldTimeMs, guard, read } = runtime;

  const tripService = async (): Promise<ReturnType<typeof import('./tripService')['createTripService']>> =>
    (await import('./tripService')).createTripService(runtime);

  return {
    assignTrip: async (request, context) => (await tripService()).assignTrip(request, context),
    confirmTransportOrder: async (request, context) => (await tripService()).confirmTransportOrder(request, context),
    getTransportRequest: async (request, context) => {
      const { projectTransportRequest } = await import('./transportProjection');
      const method = LogisticsService.method.getTransportRequest;
      const { organizationId } = guard.guardPermissionCall(read, method, request, context.requestHeader);
      const record = read.get('transportRequests', request.transportRequestId);
      const view = record === undefined ? undefined : projectTransportRequest(read, record, organizationId, getWorldTimeMs());
      if (view === undefined) {
        throw errors.notFound(EntityKind.TRANSPORT_REQUEST);
      }

      return create(GetTransportRequestResponseSchema, { transportRequest: view });
    },
    getTrip: async (request, context) => (await tripService()).getTrip(request, context),
    listTransportOffers: async (request, context) => {
      const { paginateOrdered, rankTransportOffers } = await import('./transportOfferRanking');
      const method = LogisticsService.method.listTransportOffers;
      const { organizationId } = guard.guardPermissionCall(read, method, request, context.requestHeader);
      const record = read.get('transportRequests', request.transportRequestId);
      if (record?.shipperOrganizationId !== organizationId) {
        throw errors.notFound(EntityKind.TRANSPORT_REQUEST);
      }

      const candidates = rankTransportOffers(read, record, getWorldTimeMs());
      const { items, page } = paginateOrdered(
        candidates, candidate => candidate.offer.id, [organizationId, record.id], request.page, errors,
      );

      return create(ListTransportOffersResponseSchema, {
        candidates: items.map(({ isCompatible, offer, ratingBasisPoints, recommendationReason }) => create(TransportOfferCandidateSchema, {
          isCompatible,
          offer,
          ranking: isCompatible ? { ratingBasisPoints, recommendationReason } : undefined,
        })),
        page,
      });
    },
    listTransportRequests: async (request, context) => {
      const { projectTransportRequest } = await import('./transportProjection');
      const method = LogisticsService.method.listTransportRequests;
      const { organizationId } = guard.guardPermissionCall(read, method, request, context.requestHeader);
      const now = getWorldTimeMs();
      const records = read.list('transportRequests').sort((current, prev) => compareIds(current.id, prev.id));
      const candidates = records.flatMap((record) => {
        const view = projectTransportRequest(read, record, organizationId, now);

        return view === undefined ? [] : [{ id: record.id, view }];
      });
      const { items, page } = paginate(candidates, candidate => candidate.id, request.page, errors);

      return create(ListTransportRequestsResponseSchema, { page, transportRequests: items.map(candidate => candidate.view) });
    },
    listTrips: async (request, context) => (await tripService()).listTrips(request, context),
    publishTransportRequest: async (request, context) =>
      (await import('./publishTransportRequest')).publishTransportRequest(runtime, request, context),
    selectTransportOffer: async (request, context) =>
      (await import('./selectTransportOffer')).selectTransportOffer(runtime, request, context),
    submitTransportOffer: async (request, context) =>
      (await import('./submitTransportOffer')).submitTransportOffer(runtime, request, context),
  };
};

export const createLogisticsHandler = (runtime: IModuleRuntime, supportAudit: Interceptor): EngineRequestHandler => {
  const router = createServiceRouter(runtime.errors, supportAudit);
  router.service(LogisticsService, createLogisticsService(runtime));

  return createFetchHandler(createPathDispatcher(router.handlers));
};
