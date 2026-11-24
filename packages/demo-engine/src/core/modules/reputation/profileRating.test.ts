import type {
  MessageInitShape,
  MessageShape,
} from '@bufbuild/protobuf';
import type { ProfileRating } from '@skladburg/contracts/reputation/v1/organization_rating';

import {
  create,
  toBinary,
} from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import { DeliveryMethod } from '@skladburg/contracts/catalog/v1/showcase';
import {
  DealSchema,
  DealStatus,
} from '@skladburg/contracts/deal/v1/deal';
import {
  DocumentSchema,
  DocumentStatus,
  DocumentType,
} from '@skladburg/contracts/document/v1/document';
import {
  TripRecordSchema,
  TripStatus,
} from '@skladburg/contracts/logistics/v1/trip_records';
import {
  OrganizationSchema,
  ProfileKind,
} from '@skladburg/contracts/organization/v1/organization';
import { RatingMetricKind } from '@skladburg/contracts/reputation/v1/organization_rating';
import { PublishedOrganizationReviewSchema } from '@skladburg/contracts/reputation/v1/reputation';
import {
  expect,
  it,
} from 'vitest';

import type {
  IStateReader,
  IStateTransaction,
} from '../../state/index';

import {
  createEmptySnapshot,
  createEngineState,
} from '../../state/index';
import {
  createLiveMeta,
  TEST_WORLD_TIME_MS,
} from '../../state/testRecords';
import { calculateProfileRating } from './profileRating';

const RATED_ORGANIZATION_ID = 'rated-organization';
const OTHER_CUSTOMER_ID = 'other-customer';
const OTHER_SUPPLIER_ID = 'other-supplier';
const DAY_MS = 24 * 60 * 60 * 1000;
const SUBMITTED_TIME_MS = TEST_WORLD_TIME_MS - 2 * DAY_MS;
const DELIVERY_TIME_MS = TEST_WORLD_TIME_MS - DAY_MS;

const createOrganization = (verificationLevel = 3): MessageShape<typeof OrganizationSchema> => create(OrganizationSchema, {
  id: RATED_ORGANIZATION_ID,
  profiles: [
    { kind: ProfileKind.SUPPLIER, verificationLevel },
    { kind: ProfileKind.CUSTOMER, verificationLevel },
    { kind: ProfileKind.CARRIER, verificationLevel },
  ],
});

const buildState = (prepare: (transaction: IStateTransaction) => void): IStateReader => {
  const state = createEngineState(createEmptySnapshot());
  state.transact(TEST_WORLD_TIME_MS, prepare, createLiveMeta).apply();
  return state.read;
};

const createSupplierDeal = (
  id: string, init: MessageInitShape<typeof DealSchema>,
): MessageShape<typeof DealSchema> => create(DealSchema, {
  customerOrganizationId: OTHER_CUSTOMER_ID,
  id,
  status: DealStatus.CLOSED,
  submittedAt: timestampFromMs(SUBMITTED_TIME_MS),
  supplierOrganizationId: RATED_ORGANIZATION_ID,
  ...init,
});

const createSupplierResponse = (elapsedMs: number): NonNullable<MessageInitShape<typeof DealSchema>['transitions']> => [
  {
    actorSide: ProfileKind.SUPPLIER,
    at: timestampFromMs(SUBMITTED_TIME_MS + elapsedMs),
    from: DealStatus.SUBMITTED,
    to: DealStatus.AGREED,
  },
];

const putReceipt = (
  transaction: IStateTransaction,
  dealId: string,
  titleStatus: DocumentStatus,
  discrepancyActStatus: DocumentStatus | undefined,
): void => {
  transaction.put('documents', create(DocumentSchema, {
    dealId,
    id: `title-${dealId}`,
    status: titleStatus,
    type: DocumentType.RECEIPT_TITLE,
  }));
  if (discrepancyActStatus !== undefined) {
    transaction.put('documents', create(DocumentSchema, {
      dealId,
      id: `act-${dealId}`,
      status: discrepancyActStatus,
      type: DocumentType.RECEIPT_DISCREPANCY_ACT,
    }));
  }
};

const putReview = (
  transaction: IStateTransaction,
  id: string,
  role: ProfileKind,
  ratings: NonNullable<MessageInitShape<typeof PublishedOrganizationReviewSchema>['ratings']>,
): void => {
  transaction.put('dealReviews', {
    authorOrganizationId: OTHER_CUSTOMER_ID,
    dealId: `review-deal-${id}`,
    id,
    publishedAtMs: TEST_WORLD_TIME_MS,
    reviewBytes: toBinary(PublishedOrganizationReviewSchema, create(PublishedOrganizationReviewSchema, { id, ratings, role })),
    targetOrganizationId: RATED_ORGANIZATION_ID,
  });
};

const putCarrierDelivery = (
  transaction: IStateTransaction,
  id: string,
  dealInit: MessageInitShape<typeof DealSchema>,
  tripInit: Omit<MessageInitShape<typeof TripRecordSchema>, '$typeName' | '$unknown'>,
): void => {
  transaction.put('deals', createSupplierDeal(id, {
    deliveryMethod: DeliveryMethod.EXCHANGE,
    supplierOrganizationId: OTHER_SUPPLIER_ID,
    ...dealInit,
  }));
  transaction.put('trips', create(TripRecordSchema, {
    arrivedAt: timestampFromMs(DELIVERY_TIME_MS),
    customerOrganizationId: OTHER_CUSTOMER_ID,
    dealId: id,
    id: `trip-${id}`,
    status: TripStatus.CLOSED,
    supplierOrganizationId: OTHER_SUPPLIER_ID,
    transportOrder: {
      carrierOrganizationId: RATED_ORGANIZATION_ID,
      deliveryWindow: { endsAt: timestampFromMs(DELIVERY_TIME_MS), startsAt: timestampFromMs(DELIVERY_TIME_MS - 1000) },
    },
    ...tripInit,
  }));
};

const metric = (rating: ProfileRating, kind: RatingMetricKind): ProfileRating['metrics'][number] | undefined =>
  rating.metrics.find(entry => entry.kind === kind);

it('renormalizes the selected weights and averages each review before converting the score', () => {
  const read = buildState((transaction) => {
    for (const [index, elapsedMs] of [DAY_MS, DAY_MS - 1, DAY_MS + 1].entries()) {
      const dealId = `deal-${String(index)}`;
      transaction.put('deals', createSupplierDeal(dealId, { transitions: createSupplierResponse(elapsedMs) }));
      putReceipt(transaction, dealId, DocumentStatus.SIGNED, index === 0 ? DocumentStatus.APPROVED : undefined);
    }
    putReview(transaction, 'review-1', ProfileKind.SUPPLIER, {
      value: { case: 'supplier', value: { documents: 1, quality: 5, timeliness: 3 } },
    });
    putReview(transaction, 'review-2', ProfileKind.SUPPLIER, {
      value: { case: 'supplier', value: { documents: 5, quality: 5, timeliness: 5 } },
    });
    putReview(transaction, 'review-3', ProfileKind.SUPPLIER, {
      value: { case: 'supplier', value: { documents: 1, quality: 1, timeliness: 1 } },
    });
    putReview(transaction, 'review-4', ProfileKind.CUSTOMER, {
      value: { case: 'customer', value: { acceptanceSpeed: 5, paymentSpeed: 5 } },
    });
  });
  const rating = calculateProfileRating(read, createOrganization(), ProfileKind.SUPPLIER);

  expect(rating).toMatchObject({ closedDealCount: 3, role: ProfileKind.SUPPLIER, scoreBasisPoints: 6071, verificationLevel: 3 });
  expect(metric(rating, RatingMetricKind.DELIVERY_ON_TIME)).toMatchObject({ sampleCount: 0, weightPercent: 30 });
  expect(metric(rating, RatingMetricKind.DELIVERY_ON_TIME)?.scoreBasisPoints).toBeUndefined();
  expect(metric(rating, RatingMetricKind.RECEIPT_WITHOUT_DISCREPANCIES)).toMatchObject({
    sampleCount: 3, scoreBasisPoints: 6667, weightPercent: 25,
  });
  expect(metric(rating, RatingMetricKind.RESPONSE_WITHIN_DAY)).toMatchObject({ sampleCount: 3, scoreBasisPoints: 6667, weightPercent: 20 });
  expect(metric(rating, RatingMetricKind.REVIEWS)).toMatchObject({ sampleCount: 3, scoreBasisPoints: 5000, weightPercent: 25 });
});

it('reports observed scores below the minimum but cannot compute a rating from reviews alone', () => {
  const read = buildState((transaction) => {
    for (const id of ['review-1', 'review-2', 'review-3']) {
      putReview(transaction, id, ProfileKind.CUSTOMER, { value: { case: 'customer', value: { acceptanceSpeed: 1, paymentSpeed: 1 } } });
    }
    transaction.put('deals', createSupplierDeal('deal-1', {
      customerOrganizationId: RATED_ORGANIZATION_ID,
      supplierOrganizationId: OTHER_SUPPLIER_ID,
      transitions: [
        {
          actorSide: ProfileKind.SUPPLIER,
          at: timestampFromMs(SUBMITTED_TIME_MS),
          from: DealStatus.SUBMITTED,
          to: DealStatus.COUNTER_OFFERED,
        },
        {
          actorSide: ProfileKind.CUSTOMER,
          at: timestampFromMs(SUBMITTED_TIME_MS + DAY_MS),
          from: DealStatus.COUNTER_OFFERED,
          to: DealStatus.AGREED,
        },
      ],
    }));
  });
  const rating = calculateProfileRating(read, createOrganization(), ProfileKind.CUSTOMER);

  expect(rating.scoreBasisPoints).toBeUndefined();
  expect(metric(rating, RatingMetricKind.REVIEWS)).toMatchObject({ sampleCount: 3, scoreBasisPoints: 0 });
  expect(metric(rating, RatingMetricKind.RESPONSE_WITHIN_DAY)).toMatchObject({ sampleCount: 1, scoreBasisPoints: 10_000 });
});

it('reads only signed final receipts and counts an approved discrepancy act', () => {
  const read = buildState((transaction) => {
    for (const id of ['closed-with-dispute', 'closed-with-void-act', 'closed-pending-title', 'closed-unobserved', 'active-receipt']) {
      transaction.put('deals', createSupplierDeal(id, { status: id === 'active-receipt' ? DealStatus.ACCEPTED : DealStatus.CLOSED }));
    }
    putReceipt(transaction, 'closed-with-dispute', DocumentStatus.SIGNED, DocumentStatus.APPROVED);
    putReceipt(transaction, 'closed-with-void-act', DocumentStatus.SIGNED, DocumentStatus.ANNULLED);
    putReceipt(transaction, 'closed-pending-title', DocumentStatus.APPROVED, undefined);
    putReceipt(transaction, 'active-receipt', DocumentStatus.SIGNED, undefined);
  });

  const rating = calculateProfileRating(read, createOrganization(), ProfileKind.SUPPLIER);

  expect(rating.closedDealCount).toBe(4);
  expect(metric(rating, RatingMetricKind.RECEIPT_WITHOUT_DISCREPANCIES)).toMatchObject({ sampleCount: 2, scoreBasisPoints: 5000 });
});

it('compares actual carrier arrival to the contractual window and verifies deal and trip identities', () => {
  const read = buildState((transaction) => {
    putCarrierDelivery(transaction, 'in-window', {}, {});
    putCarrierDelivery(transaction, 'early', {}, { arrivedAt: timestampFromMs(DELIVERY_TIME_MS - 1001) });
    putCarrierDelivery(transaction, 'late', {}, {
      arrivedAt: timestampFromMs(DELIVERY_TIME_MS + 1),
      assignment: { arrivalAt: timestampFromMs(DELIVERY_TIME_MS) },
    });
    putCarrierDelivery(transaction, 'missing', {}, { arrivedAt: undefined, assignment: { arrivalAt: timestampFromMs(DELIVERY_TIME_MS) } });
    putCarrierDelivery(transaction, 'mismatch', {}, { customerOrganizationId: 'unrelated-customer' });
    putCarrierDelivery(transaction, 'direct', { deliveryMethod: DeliveryMethod.SUPPLIER }, {});
    putCarrierDelivery(transaction, 'open', { status: DealStatus.CLAIM }, { status: TripStatus.DELIVERED });
    putCarrierDelivery(transaction, 'wrong-carrier', {}, { transportOrder: { carrierOrganizationId: 'unrelated-carrier' } });
  });
  const rating = calculateProfileRating(read, createOrganization(), ProfileKind.CARRIER);

  expect(rating).toMatchObject({ closedDealCount: 4, openDisputeCount: 1, scoreBasisPoints: 5000, verificationLevel: 3 });
  expect(metric(rating, RatingMetricKind.DELIVERY_ON_TIME)).toMatchObject({ sampleCount: 4, scoreBasisPoints: 5000 });
});

it.each([
  { baseVerificationLevel: 2, expectedLevel: 2, hasOpenClaim: false },
  { baseVerificationLevel: 3, expectedLevel: 4, hasOpenClaim: false },
  { baseVerificationLevel: 3, expectedLevel: 3, hasOpenClaim: true },
  { baseVerificationLevel: 4, expectedLevel: 3, hasOpenClaim: true },
])('resolves verification level $expectedLevel with base $baseVerificationLevel and open dispute $hasOpenClaim', ({
  baseVerificationLevel, expectedLevel, hasOpenClaim,
}) => {
  const read = buildState((transaction) => {
    for (const index of [0, 1, 2, 3, 4]) {
      transaction.put('deals', createSupplierDeal(`deal-${String(index)}`, {
        transitions: [...createSupplierResponse(index === 0 ? DAY_MS + 1 : DAY_MS), {
          from: DealStatus.ACCEPTING,
          to: index === 0 ? DealStatus.CLAIM : DealStatus.ACCEPTED,
        }],
      }));
    }
    if (hasOpenClaim) {
      transaction.put('deals', createSupplierDeal('claim', { status: DealStatus.CLAIM }));
    }
  });
  const rating = calculateProfileRating(read, createOrganization(baseVerificationLevel), ProfileKind.SUPPLIER);

  expect(rating).toMatchObject({
    closedDealCount: 5,
    openDisputeCount: hasOpenClaim ? 1 : 0,
    pastDisputeCount: 1,
    scoreBasisPoints: 8000,
    verificationLevel: expectedLevel,
  });
});

it('counts only timed first responses from the responsible role and excludes negative intervals', () => {
  const read = buildState((transaction) => {
    transaction.put('deals', createSupplierDeal('rejected', {
      status: DealStatus.REJECTED,
      transitions: [{
        actorSide: ProfileKind.SUPPLIER,
        at: timestampFromMs(SUBMITTED_TIME_MS + DAY_MS),
        from: DealStatus.SUBMITTED,
        to: DealStatus.REJECTED,
      }],
    }));
    transaction.put('deals', createSupplierDeal('countered', {
      status: DealStatus.COUNTER_OFFERED,
      transitions: [
        {
          actorSide: ProfileKind.UNSPECIFIED,
          at: timestampFromMs(SUBMITTED_TIME_MS),
          from: DealStatus.SUBMITTED,
          to: DealStatus.COUNTER_OFFERED,
        },
        {
          actorSide: ProfileKind.SUPPLIER,
          at: timestampFromMs(SUBMITTED_TIME_MS + DAY_MS + 1),
          from: DealStatus.SUBMITTED,
          to: DealStatus.COUNTER_OFFERED,
        },
        ...createSupplierResponse(1),
      ],
    }));
    transaction.put('deals', createSupplierDeal('invalid', { transitions: createSupplierResponse(-1) }));
    transaction.put('deals', createSupplierDeal('missing', { submittedAt: undefined, transitions: createSupplierResponse(1) }));
  });

  const rating = calculateProfileRating(read, createOrganization(), ProfileKind.SUPPLIER);

  expect(rating.scoreBasisPoints).toBeUndefined();
  expect(metric(rating, RatingMetricKind.RESPONSE_WITHIN_DAY)).toMatchObject({ sampleCount: 2, scoreBasisPoints: 5000 });
});
