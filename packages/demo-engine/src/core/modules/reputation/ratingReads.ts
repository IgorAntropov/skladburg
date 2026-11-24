import type {
  HandlerContext,
  Interceptor,
  ServiceImpl,
} from '@connectrpc/connect';
import type {
  GetOrganizationRatingRequest,
  GetOrganizationRatingResponse,
  ListOrganizationRatingChangesRequest,
  ListOrganizationRatingChangesResponse,
} from '@skladburg/contracts/reputation/v1/organization_rating';

import {
  create,
  fromBinary,
} from '@bufbuild/protobuf';
import { timestampMs } from '@bufbuild/protobuf/wkt';
import { createFetchHandler } from '@connectrpc/connect/protocol';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import {
  GetOrganizationRatingResponseSchema,
  ListOrganizationRatingChangesResponseSchema,
  OrganizationRatingService,
  ProfileRatingSchema,
  RatingChangeSchema,
} from '@skladburg/contracts/reputation/v1/organization_rating';

import type { EngineRequestHandler } from '../../router/engineRouter';
import type { IModuleRuntime } from '../moduleRuntime';

import {
  createPathDispatcher,
  createServiceRouter,
} from '../../router/engineRouter';
import { compareIds } from '../../state/index';
import { profileRatingKey } from '../../state/ratingRecords';
import { isOrganizationVisibleToViewer } from '../../visibility/index';
import { paginate } from '../pagination';
import {
  calculateProfileRating,
  RATING_POLICY,
} from './profileRating';

const getOrganizationRating = (
  runtime: IModuleRuntime, request: GetOrganizationRatingRequest, context: HandlerContext,
): GetOrganizationRatingResponse => {
  const { errors, guard, read } = runtime;
  const method = OrganizationRatingService.method.getOrganizationRating;
  const caller = guard.guardPermissionCall(read, method, request, context.requestHeader);
  const organization = read.get('organizations', request.organizationId);
  if (caller.admission.kind !== 'membership' || organization === undefined
    || !isOrganizationVisibleToViewer(read, caller.organizationId, organization)) {
    throw errors.notFound(EntityKind.ORGANIZATION);
  }

  const profiles = organization.profiles.flatMap(({ kind }) => {
    if (kind === ProfileKind.UNSPECIFIED) {
      return [];
    }
    const record = read.get('profileRatings', profileRatingKey(organization.id, kind));
    return [record === undefined ? calculateProfileRating(read, organization, kind) : fromBinary(ProfileRatingSchema, record.bytes)];
  });
  return create(GetOrganizationRatingResponseSchema, { policy: RATING_POLICY, profiles });
};

const listOrganizationRatingChanges = (
  runtime: IModuleRuntime, request: ListOrganizationRatingChangesRequest, context: HandlerContext,
): ListOrganizationRatingChangesResponse => {
  const { errors, guard, read } = runtime;
  const method = OrganizationRatingService.method.listOrganizationRatingChanges;
  const caller = guard.guardPermissionCall(read, method, request, context.requestHeader);
  if (caller.admission.kind !== 'membership') {
    throw errors.notFound(EntityKind.ORGANIZATION);
  }

  const records = read.listBy('ratingChanges', 'organizationId', caller.organizationId).map((record) => {
    const change = fromBinary(RatingChangeSchema, record.bytes);
    const occurredAtMs = change.occurredAt === undefined ? 0 : timestampMs(change.occurredAt);
    return { change, id: record.id, occurredAtMs, revision: record.revision };
  }).sort((current, prev) =>
    prev.occurredAtMs - current.occurredAtMs || prev.revision - current.revision || compareIds(current.id, prev.id));
  const { items, page } = paginate(records, record => record.id, request.page, errors);
  return create(ListOrganizationRatingChangesResponseSchema, {
    changes: items.map(record => record.change),
    page,
  });
};

export const createOrganizationRatingService = (runtime: IModuleRuntime): ServiceImpl<typeof OrganizationRatingService> => ({
  getOrganizationRating: (request, context) => getOrganizationRating(runtime, request, context),
  listOrganizationRatingChanges: (request, context) => listOrganizationRatingChanges(runtime, request, context),
});

export const createOrganizationRatingHandler = (runtime: IModuleRuntime, supportAudit: Interceptor): EngineRequestHandler => {
  const router = createServiceRouter(runtime.errors, supportAudit);
  router.service(OrganizationRatingService, createOrganizationRatingService(runtime));
  return createFetchHandler(createPathDispatcher(router.handlers));
};
