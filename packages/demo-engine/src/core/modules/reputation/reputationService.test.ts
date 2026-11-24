import type { Client } from '@connectrpc/connect';
import type { Event } from '@skladburg/contracts/event/v1/event';
import type {
  CreateDealReviewRequest,
  ReviewRatings,
} from '@skladburg/contracts/reputation/v1/reputation';

import { create } from '@bufbuild/protobuf';
import { WireType } from '@bufbuild/protobuf/wire';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import { createClient } from '@connectrpc/connect';
import { DeliveryMethod } from '@skladburg/contracts/catalog/v1/showcase';
import { ErrorCode } from '@skladburg/contracts/common/v1/error';
import {
  DealSchema,
  DealStatus,
} from '@skladburg/contracts/deal/v1/deal';
import {
  TripRecordSchema,
  TripStatus,
} from '@skladburg/contracts/logistics/v1/trip_records';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import {
  ReputationService,
  ReviewRatingsSchema,
} from '@skladburg/contracts/reputation/v1/reputation';
import {
  organizationChannel,
  SUPPORT_SESSION_HEADER,
} from '@skladburg/contracts/runtime';
import {
  SupportAccessMode,
  SupportAccessSection,
  SupportAccessStatus,
} from '@skladburg/contracts/support/v1/support_access';
import {
  expect,
  it,
} from 'vitest';

import type { IDemoEngine } from '../../engine/engineTypes';
import type { SpyStorageValue } from '../../engine/testing/engineHarness';

import {
  createEngineTransport,
  createSpyStorage,
  createTestEngine,
} from '../../engine/testing/engineHarness';
import {
  createSeedSnapshot,
  SeedOrganizationId,
  SeedUserId,
} from '../../seed/index';
import { TABLE_DEFINITIONS } from '../../state/index';
import { createTestSupportAccessSession } from '../../state/testRecords';
import {
  callAs,
  captureError,
  readErrorDetail,
} from '../testing/moduleHarness';

interface ReviewFixtureValue {
  client: Client<typeof ReputationService>;
  engine: IDemoEngine;
  storage: SpyStorageValue;
}

const DEAL_ID = '92000001-0000-4000-8000-000000000000';
const TRIP_ID = '92000002-0000-4000-8000-000000000000';
const SUPPORT_ID = '92000003-0000-4000-8000-000000000000';
const CUSTOMER_ID = SeedOrganizationId.CUSTOMER_1;
const SUPPLIER_ID = SeedOrganizationId.SUPPLIER_1;
const CARRIER_ID = SeedOrganizationId.CARRIER_1;
const PUBLIC_VIEWER_ID = SeedOrganizationId.CUSTOMER_2;
const CUSTOMER = callAs(SeedUserId.ADMIN_1, CUSTOMER_ID);
const SUPPLIER = callAs(SeedUserId.ADMIN_2, SUPPLIER_ID);
const CARRIER = callAs(SeedUserId.ADMIN_4, CARRIER_ID);
const PUBLIC_VIEWER = callAs(SeedUserId.ADMIN_5, PUBLIC_VIEWER_ID);
const FORMER_BIDDER = callAs(SeedUserId.ADMIN_8, SeedOrganizationId.CARRIER_2);
const UNVERIFIED_VIEWER = callAs(SeedUserId.ADMIN_9, SeedOrganizationId.SUPPLIER_5);
const STOREKEEPER = callAs(SeedUserId.STOREKEEPER_1, CUSTOMER_ID);
const SUPPLIER_RATINGS = create(ReviewRatingsSchema, { value: { case: 'supplier', value: { documents: 4, quality: 5, timeliness: 3 } } });
const CUSTOMER_RATINGS = create(ReviewRatingsSchema, { value: { case: 'customer', value: { acceptanceSpeed: 4, paymentSpeed: 5 } } });
const CARRIER_RATINGS = create(ReviewRatingsSchema, { value: { case: 'carrier', value: { cargoSafety: 5, punctuality: 4 } } });

const keyFor = (number: number): string => `93000001-0000-4000-8000-${String(number).padStart(12, '0')}`;

const requestFor = (targetOrganizationId: string, ratings: ReviewRatings, key = 1): CreateDealReviewRequest =>
  create(ReputationService.method.createDealReview.input, { dealId: DEAL_ID, idempotencyKey: keyFor(key), ratings, targetOrganizationId });

const createFixture = async (
  dealStatus = DealStatus.CLOSED, tripStatus = TripStatus.CLOSED, deliveryMethod = DeliveryMethod.EXCHANGE,
): Promise<ReviewFixtureValue> => {
  const snapshot = createSeedSnapshot();
  const submittedAt = timestampFromMs(snapshot.meta.worldTimeMs);
  const deal = create(DealSchema, {
    customerOrganizationId: CUSTOMER_ID, deliveryMethod, id: DEAL_ID, status: dealStatus, submittedAt, supplierOrganizationId: SUPPLIER_ID,
  });
  const trip = create(TripRecordSchema, {
    customerOrganizationId: CUSTOMER_ID, dealId: DEAL_ID, id: TRIP_ID, status: tripStatus, supplierOrganizationId: SUPPLIER_ID,
    transportOrder: { carrierOrganizationId: CARRIER_ID },
  });
  const support = createTestSupportAccessSession(SUPPORT_ID, CUSTOMER_ID, SeedUserId.OPERATOR_SUPER_ADMIN_1, SupportAccessStatus.ACTIVE, {
    expiresAt: timestampFromMs(snapshot.meta.worldTimeMs + 60_000), mode: SupportAccessMode.EDIT, section: SupportAccessSection.ALL,
  });
  const storage = createSpyStorage({
    ...snapshot,
    collections: {
      ...snapshot.collections,
      deals: new Map([[DEAL_ID, TABLE_DEFINITIONS.deals.encode(deal)]]),
      supportAccessSessions: new Map([[SUPPORT_ID, TABLE_DEFINITIONS.supportAccessSessions.encode(support)]]),
      trips: new Map([[TRIP_ID, TABLE_DEFINITIONS.trips.encode(trip)]]),
    },
  });
  const { engine } = await createTestEngine({ storage });
  return { client: createClient(ReputationService, createEngineTransport(engine, true)), engine, storage };
};

it('lets each participant of a closed exchange deal review the other two organizations', async () => {
  const { client } = await createFixture();
  const directions = [
    { options: CUSTOMER, ratings: SUPPLIER_RATINGS, role: ProfileKind.SUPPLIER, targetId: SUPPLIER_ID },
    { options: CUSTOMER, ratings: CARRIER_RATINGS, role: ProfileKind.CARRIER, targetId: CARRIER_ID },
    { options: SUPPLIER, ratings: CUSTOMER_RATINGS, role: ProfileKind.CUSTOMER, targetId: CUSTOMER_ID },
    { options: SUPPLIER, ratings: CARRIER_RATINGS, role: ProfileKind.CARRIER, targetId: CARRIER_ID },
    { options: CARRIER, ratings: CUSTOMER_RATINGS, role: ProfileKind.CUSTOMER, targetId: CUSTOMER_ID },
    { options: CARRIER, ratings: SUPPLIER_RATINGS, role: ProfileKind.SUPPLIER, targetId: SUPPLIER_ID },
  ];

  for (const [index, { options, ratings, role, targetId }] of directions.entries()) {
    expect(await client.createDealReview(requestFor(targetId, ratings, index + 1), options)).toMatchObject({
      counterparty: { organizationId: targetId, role, submittedRatings: ratings },
    });
  }

  for (const options of [CUSTOMER, SUPPLIER, CARRIER]) {
    const { counterparties } = await client.getDealReviewContext({ dealId: DEAL_ID }, options);
    expect(counterparties).toHaveLength(2);
    expect(counterparties.every(counterparty => counterparty.submittedRatings !== undefined)).toBe(true);
  }
});

it('does not infer participation from a carrier profile, a non-closed trip or supplier delivery', async () => {
  const { client } = await createFixture();
  const { client: delivered } = await createFixture(DealStatus.CLOSED, TripStatus.DELIVERED);
  const { client: supplierDelivery } = await createFixture(DealStatus.CLOSED, TripStatus.CLOSED, DeliveryMethod.SUPPLIER);
  const { client: openDeal } = await createFixture(DealStatus.SUBMITTED);

  for (const [api, options] of [
    [client, FORMER_BIDDER], [client, PUBLIC_VIEWER], [delivered, CARRIER], [supplierDelivery, CARRIER],
  ] as const) {
    const error = await captureError(api.getDealReviewContext({ dealId: DEAL_ID }, options));
    expect(readErrorDetail(error).code).toBe(ErrorCode.NOT_FOUND);
  }

  expect((await supplierDelivery.getDealReviewContext({ dealId: DEAL_ID }, CUSTOMER)).counterparties).toMatchObject([
    { organizationId: SUPPLIER_ID, role: ProfileKind.SUPPLIER },
  ]);
  const notClosed = await captureError(openDeal.createDealReview(requestFor(SUPPLIER_ID, SUPPLIER_RATINGS), CUSTOMER));
  expect(readErrorDetail(notClosed).code).toBe(ErrorCode.INVALID_TRANSITION);
});

it('enforces permissions, membership, role-specific assessments and distinct counterparties', async () => {
  const { client } = await createFixture();
  const supportHeaders = new Headers(callAs(SeedUserId.OPERATOR_SUPER_ADMIN_1, CUSTOMER_ID).headers);
  supportHeaders.set(SUPPORT_SESSION_HEADER, SUPPORT_ID);
  const request = requestFor(SUPPLIER_ID, SUPPLIER_RATINGS);

  for (const options of [STOREKEEPER, { headers: supportHeaders }]) {
    const error = await captureError(client.createDealReview(request, options));
    expect(readErrorDetail(error).code).toBe(ErrorCode.PERMISSION_DENIED);
  }

  for (const targetId of [CUSTOMER_ID, PUBLIC_VIEWER_ID]) {
    const error = await captureError(client.createDealReview(requestFor(targetId, CUSTOMER_RATINGS), CUSTOMER));
    expect(readErrorDetail(error).code).toBe(ErrorCode.NOT_FOUND);
  }

  const mismatch = await captureError(client.createDealReview(requestFor(SUPPLIER_ID, CARRIER_RATINGS), CUSTOMER));
  expect(readErrorDetail(mismatch).params).toMatchObject({
    case: 'validationFailed', value: { violations: [expect.objectContaining({ ruleId: 'review.ratings_role' })] },
  });
});

it('projects only known ratings fields from the request into the published review', async () => {
  const { client } = await createFixture();
  const ratings = create(ReviewRatingsSchema, {
    value: { case: 'supplier', value: { documents: 4, quality: 5, timeliness: 3 } },
  });
  const unknown = [{ data: new Uint8Array([31]), no: 100, wireType: WireType.Varint }];
  ratings.$unknown = unknown;
  if (ratings.value.case === 'supplier') {
    ratings.value.value.$unknown = unknown;
  }

  const response = await client.createDealReview(requestFor(SUPPLIER_ID, ratings), CUSTOMER);
  expect(response.counterparty?.submittedRatings).toEqual(SUPPLIER_RATINGS);
  const { reviews } = await client.listOrganizationReviews({ organizationId: SUPPLIER_ID }, PUBLIC_VIEWER);
  expect(reviews[0]?.ratings).toEqual(SUPPLIER_RATINGS);
});

it('publishes once across tabs and retries, exposes only ratings, and restores a saved review', async () => {
  const { client, engine, storage } = await createFixture();
  const secondTab = createClient(ReputationService, createEngineTransport(engine, true, 'second-tab'));
  const request = requestFor(SUPPLIER_ID, SUPPLIER_RATINGS);
  const events: Event[] = [];
  const subscription = engine.subscribe(organizationChannel(PUBLIC_VIEWER_ID), new Headers(PUBLIC_VIEWER.headers), (batch) => {
    events.push(...batch);
  });
  expect(subscription.kind).toBe('subscribed');

  storage.failNextCommit();
  await captureError(client.createDealReview(request, CUSTOMER));
  expect((await client.listOrganizationReviews({ organizationId: SUPPLIER_ID }, PUBLIC_VIEWER)).reviews).toEqual([]);
  expect(events).toHaveLength(0);

  const [first, duplicate] = await Promise.all([
    client.createDealReview(request, CUSTOMER), secondTab.createDealReview(requestFor(SUPPLIER_ID, SUPPLIER_RATINGS, 2), CUSTOMER),
  ]);
  expect(first).toEqual(duplicate);
  expect(await client.createDealReview(request, CUSTOMER)).toEqual(first);
  const changed = create(ReviewRatingsSchema, { value: { case: 'supplier', value: { documents: 1, quality: 1, timeliness: 1 } } });
  const error = await captureError(client.createDealReview(requestFor(SUPPLIER_ID, changed, 3), CUSTOMER));
  expect(readErrorDetail(error).params).toMatchObject({
    case: 'validationFailed', value: { violations: [expect.objectContaining({ ruleId: 'review.already_exists' })] },
  });

  const { reviews } = await client.listOrganizationReviews({ organizationId: SUPPLIER_ID }, PUBLIC_VIEWER);
  const [review] = reviews;
  expect(review?.id).toMatch(/^[0-9a-f-]{36}$/u);
  expect(reviews).toEqual([{
    $typeName: 'reputation.v1.PublishedOrganizationReview', id: review?.id, ratings: SUPPLIER_RATINGS, role: ProfileKind.SUPPLIER,
  }]);
  expect(JSON.stringify(reviews)).not.toContain(CUSTOMER_ID);
  expect(JSON.stringify(reviews)).not.toContain(DEAL_ID);
  expect(events.map(event => event.payload)).toMatchObject([
    { case: 'organizationReviewsChanged', value: {} }, { case: 'organizationRatingChanged', value: {} },
  ]);
  expect(readErrorDetail(await captureError(client.listOrganizationReviews({ organizationId: SUPPLIER_ID }, UNVERIFIED_VIEWER))).code)
    .toBe(ErrorCode.NOT_FOUND);

  const { engine: restarted } = await createTestEngine({ storage });
  const next = createClient(ReputationService, createEngineTransport(restarted, true));
  expect((await next.listOrganizationReviews({ organizationId: SUPPLIER_ID }, PUBLIC_VIEWER)).reviews).toEqual(reviews);
  expect(await next.createDealReview(request, CUSTOMER)).toEqual(first);
});
