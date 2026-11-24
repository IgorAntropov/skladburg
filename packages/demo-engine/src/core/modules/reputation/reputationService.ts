import type {
  Interceptor,
  ServiceImpl,
} from '@connectrpc/connect';
import type {
  DealReviewCounterparty,
  PublishedOrganizationReview,
  ReviewRatings,
} from '@skladburg/contracts/reputation/v1/reputation';

import {
  create,
  equals,
  fromBinary,
  toBinary,
} from '@bufbuild/protobuf';
import { createFetchHandler } from '@connectrpc/connect/protocol';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import { OrganizationReviewsChangedSchema } from '@skladburg/contracts/event/v1/event';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import {
  CreateDealReviewResponseSchema,
  DealReviewCounterpartySchema,
  GetDealReviewContextResponseSchema,
  ListOrganizationReviewsResponseSchema,
  PublishedOrganizationReviewSchema,
  ReputationService,
  ReviewRatingsSchema,
} from '@skladburg/contracts/reputation/v1/reputation';
import { organizationChannel } from '@skladburg/contracts/runtime';

import type { EngineRequestHandler } from '../../router/engineRouter';
import type { DealReviewRecordValue } from '../../state/dealReviewRecord';
import type {
  IStateReader,
  IStateTransaction,
} from '../../state/index';
import type { IModuleRuntime } from '../moduleRuntime';
import type { ReviewParticipantValue } from './reviewParticipation';

import {
  createPathDispatcher,
  createServiceRouter,
} from '../../router/engineRouter';
import { dealReviewPairKey } from '../../state/dealReviewRecord';
import { compareIds } from '../../state/index';
import {
  getVisibleOrganizationShowcase,
  isOrganizationVerified,
} from '../../visibility/index';
import { paginate } from '../pagination';
import { readReviewCounterparties } from './reviewParticipation';

const RATINGS_CASE = {
  [ProfileKind.CARRIER]: 'carrier',
  [ProfileKind.CUSTOMER]: 'customer',
  [ProfileKind.SUPPLIER]: 'supplier',
  [ProfileKind.UNSPECIFIED]: undefined,
} as const satisfies Record<ProfileKind, string | undefined>;

const decodeReview = ({ reviewBytes }: DealReviewRecordValue): PublishedOrganizationReview =>
  fromBinary(PublishedOrganizationReviewSchema, reviewBytes);

const readOwnReview = (
  reader: IStateReader, dealId: string, authorId: string, targetId: string,
): PublishedOrganizationReview | undefined => {
  const [record] = reader.listBy('dealReviews', 'pair', dealReviewPairKey(dealId, authorId, targetId));
  return record === undefined ? undefined : decodeReview(record);
};

const toCounterparty = (party: ReviewParticipantValue, ratings: ReviewRatings | undefined): DealReviewCounterparty =>
  create(DealReviewCounterpartySchema, { ...party, submittedRatings: ratings });

const publishReviewChange = (runtime: IModuleRuntime, transaction: IStateTransaction, authorId: string): void => {
  for (const organization of transaction.list('organizations')) {
    if (organization.id === authorId || isOrganizationVerified(organization)) {
      runtime.outbox.add(transaction, organizationChannel(organization.id), {
        case: 'organizationReviewsChanged', value: create(OrganizationReviewsChangedSchema),
      });
    }
  }
};

export const createReputationService = (runtime: IModuleRuntime): ServiceImpl<typeof ReputationService> => {
  const { command, errors, guard, idempotency, read } = runtime;
  const { createDealReview, getDealReviewContext, listOrganizationReviews } = ReputationService.method;

  return {
    createDealReview: (request, context) => command((transaction) => {
      const caller = guard.guardPermissionCall(transaction, createDealReview, request, context.requestHeader);
      const { organizationId } = caller;
      const { dealId, ratings, targetOrganizationId } = request;
      const target = readReviewCounterparties(transaction, errors, caller, dealId)
        .find(party => party.organizationId === targetOrganizationId);
      if (target === undefined) {
        throw errors.notFound(EntityKind.ORGANIZATION);
      }
      if (ratings === undefined || ratings.value.case !== RATINGS_CASE[target.role]) {
        throw errors.validationFailed([{ fieldPath: 'ratings', ruleId: 'review.ratings_role' }]);
      }
      const publicRatings = fromBinary(ReviewRatingsSchema, toBinary(ReviewRatingsSchema, ratings, { writeUnknownFields: false }));

      return idempotency.run(transaction, {
        handler: () => {
          const previous = readOwnReview(transaction, dealId, organizationId, targetOrganizationId);
          if (previous !== undefined) {
            if (previous.ratings === undefined || !equals(ReviewRatingsSchema, publicRatings, previous.ratings)) {
              throw errors.validationFailed([{ fieldPath: 'target_organization_id', ruleId: 'review.already_exists' }]);
            }
            return create(CreateDealReviewResponseSchema, { counterparty: toCounterparty(target, previous.ratings) });
          }

          const id = runtime.random.uuid();
          if (transaction.get('dealReviews', id) !== undefined) {
            throw errors.unavailable();
          }
          const review = create(PublishedOrganizationReviewSchema, { id, ratings: publicRatings, role: target.role });
          transaction.put('dealReviews', {
            authorOrganizationId: organizationId, dealId, id, publishedAtMs: transaction.worldTimeMs,
            reviewBytes: toBinary(PublishedOrganizationReviewSchema, review), targetOrganizationId,
          });
          publishReviewChange(runtime, transaction, organizationId);
          return create(CreateDealReviewResponseSchema, { counterparty: toCounterparty(target, publicRatings) });
        },
        idempotencyKey: request.idempotencyKey,
        method: createDealReview,
        request,
        scope: organizationId,
      });
    }),
    getDealReviewContext: (request, context) => {
      const caller = guard.guardMemberCall(read, getDealReviewContext, request, context.requestHeader);
      const { dealId } = request;
      const counterparties = readReviewCounterparties(read, errors, caller, dealId).map(party =>
        toCounterparty(party, readOwnReview(read, dealId, caller.organizationId, party.organizationId)?.ratings));
      return create(GetDealReviewContextResponseSchema, { counterparties });
    },
    listOrganizationReviews: (request, context) => {
      const caller = guard.guardPermissionCall(read, listOrganizationReviews, request, context.requestHeader);
      const viewer = read.get('organizations', caller.organizationId);
      const { organizationId } = request;
      if (caller.admission.kind !== 'membership' || viewer === undefined || !isOrganizationVerified(viewer)
        || getVisibleOrganizationShowcase(read, caller.organizationId, organizationId) === undefined) {
        throw errors.notFound(EntityKind.ORGANIZATION);
      }
      const records = read.listBy('dealReviews', 'targetOrganizationId', organizationId)
        .sort((current, prev) => prev.publishedAtMs - current.publishedAtMs || compareIds(current.id, prev.id));
      const { items, page } = paginate(records, record => record.id, request.page, errors);
      return create(ListOrganizationReviewsResponseSchema, { page, reviews: items.map(decodeReview) });
    },
  };
};

export const createReputationHandler = (runtime: IModuleRuntime, supportAudit: Interceptor): EngineRequestHandler => {
  const router = createServiceRouter(runtime.errors, supportAudit);
  router.service(ReputationService, createReputationService(runtime));
  return createFetchHandler(createPathDispatcher(router.handlers));
};
