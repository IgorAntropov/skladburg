import type { Event } from '@skladburg/contracts/event/v1/event';

import {
  create,
  toBinary,
} from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import { createClient } from '@connectrpc/connect';
import { ErrorCode } from '@skladburg/contracts/common/v1/error';
import {
  DealSchema,
  DealStatus,
} from '@skladburg/contracts/deal/v1/deal';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import { OrganizationShowcaseService } from '@skladburg/contracts/organization/v1/showcase';
import {
  OrganizationRatingService,
  RatingChangeReason,
  RatingMetricKind,
} from '@skladburg/contracts/reputation/v1/organization_rating';
import {
  PublishedOrganizationReviewSchema,
  ReputationService,
} from '@skladburg/contracts/reputation/v1/reputation';
import { marketChannel } from '@skladburg/contracts/runtime';
import {
  expect,
  it,
} from 'vitest';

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
import {
  callAs,
  captureError,
  readErrorDetail,
} from '../testing/moduleHarness';

const SUPPLIER_ID = SeedOrganizationId.SUPPLIER_2;
const CUSTOMER_ID = SeedOrganizationId.CUSTOMER_1;
const SUPPLIER = callAs(SeedUserId.ADMIN_3, SUPPLIER_ID);
const CUSTOMER = callAs(SeedUserId.ADMIN_1, CUSTOMER_ID);
const STOREKEEPER = callAs(SeedUserId.STOREKEEPER_1, CUSTOMER_ID);
const UNVERIFIED_ID = SeedOrganizationId.SUPPLIER_5;
const UNVERIFIED = callAs(SeedUserId.ADMIN_9, UNVERIFIED_ID);
const DEAL_IDS = [1, 2, 3, 4].map(number => `9400000${String(number)}-0000-4000-8000-000000000000`);
const PREVIOUS_REVIEW_ID = '96000001-0000-4000-8000-000000000000';

it('migrates rating facts and atomically projects changes from reviews across restarts', async () => {
  const seed = createSeedSnapshot();
  const submittedAt = timestampFromMs(seed.meta.worldTimeMs - 3_600_000);
  const responseAt = timestampFromMs(seed.meta.worldTimeMs - 1_800_000);
  const oldReview = create(PublishedOrganizationReviewSchema, {
    id: PREVIOUS_REVIEW_ID,
    ratings: { value: { case: 'customer', value: { acceptanceSpeed: 4, paymentSpeed: 5 } } },
    role: ProfileKind.CUSTOMER,
  });
  const storage = createSpyStorage({
    ...seed,
    collections: {
      ...seed.collections,
      dealReviews: new Map([[PREVIOUS_REVIEW_ID, TABLE_DEFINITIONS.dealReviews.encode({
        authorOrganizationId: SUPPLIER_ID,
        dealId: DEAL_IDS[0] ?? '',
        id: PREVIOUS_REVIEW_ID,
        publishedAtMs: seed.meta.worldTimeMs,
        reviewBytes: toBinary(PublishedOrganizationReviewSchema, oldReview),
        targetOrganizationId: CUSTOMER_ID,
      })]]),
      deals: new Map(DEAL_IDS.map((dealId) => {
        const deal = create(DealSchema, {
          customerOrganizationId: CUSTOMER_ID,
          id: dealId,
          status: DealStatus.CLOSED,
          submittedAt,
          supplierOrganizationId: SUPPLIER_ID,
          transitions: [{ actorSide: ProfileKind.SUPPLIER, at: responseAt, from: DealStatus.SUBMITTED, to: DealStatus.AGREED }],
        });

        return [deal.id, TABLE_DEFINITIONS.deals.encode(deal)];
      })),
    },
    schemaVersion: 36,
  });
  const { engine } = await createTestEngine({ storage });
  const transport = createEngineTransport(engine, true);
  const client = createClient(OrganizationRatingService, transport);
  const reviews = createClient(ReputationService, transport);
  const showcase = createClient(OrganizationShowcaseService, transport);
  const organizationId = SUPPLIER_ID;
  const marketEvents: Event[] = [];
  expect(engine.subscribe(marketChannel(), new Headers(CUSTOMER.headers), (events) => {
    marketEvents.push(...events);
  }).kind).toBe('subscribed');

  expect(await client.getOrganizationRating({ organizationId }, CUSTOMER)).toMatchObject({
    profiles: [{ closedDealCount: 4, role: ProfileKind.SUPPLIER, scoreBasisPoints: 10_000, verificationLevel: 4 }],
  });
  expect((await storage.load())?.collections.dealReviews.has(PREVIOUS_REVIEW_ID)).toBe(true);
  const customerRating = await client.getOrganizationRating({ organizationId: CUSTOMER_ID }, SUPPLIER);
  expect(customerRating.profiles[0]?.metrics.find(metric => metric.kind === RatingMetricKind.REVIEWS))
    .toMatchObject({ sampleCount: 1, scoreBasisPoints: 8750 });
  expect(await showcase.listOrganizationShowcases({ minVerificationLevel: 4 }, CUSTOMER)).toMatchObject({
    organizations: [{ id: organizationId, profiles: [{ verificationLevel: 4 }] }],
  });
  expect((await client.listOrganizationRatingChanges({}, SUPPLIER)).changes).toMatchObject([
    { reason: RatingChangeReason.INITIAL, scoreBasisPoints: 10_000, verificationLevel: 4 },
  ]);
  const customerHistory = await client.listOrganizationRatingChanges({}, CUSTOMER);
  expect(customerHistory.changes.every(change => change.role === ProfileKind.CUSTOMER)).toBe(true);
  expect(readErrorDetail(await captureError(client.getOrganizationRating({ organizationId }, STOREKEEPER))).code)
    .toBe(ErrorCode.PERMISSION_DENIED);
  expect(readErrorDetail(await captureError(client.getOrganizationRating({ organizationId }, UNVERIFIED))).code).toBe(ErrorCode.NOT_FOUND);
  expect(await client.getOrganizationRating({ organizationId: UNVERIFIED_ID }, UNVERIFIED)).toMatchObject({
    profiles: [{ verificationLevel: 0 }],
  });

  for (const [index, dealId] of DEAL_IDS.entries()) {
    const stars = index === 3 ? 5 : 1;
    const review = create(ReputationService.method.createDealReview.input, {
      dealId,
      idempotencyKey: `9500000${String(index + 1)}-0000-4000-8000-000000000000`,
      ratings: { value: { case: 'supplier', value: { documents: stars, quality: stars, timeliness: stars } } },
      targetOrganizationId: organizationId,
    });
    if (index === 0) {
      storage.failNextCommit();
      await captureError(reviews.createDealReview(review, CUSTOMER));
      expect((await client.listOrganizationRatingChanges({}, SUPPLIER)).changes).toHaveLength(1);
    }
    const saved = await reviews.createDealReview(review, CUSTOMER);
    expect(await reviews.createDealReview(review, CUSTOMER)).toEqual(saved);
    expect(marketEvents).toHaveLength(Math.max(0, index - 1));
  }

  const { profiles } = await client.getOrganizationRating({ organizationId }, CUSTOMER);
  expect(profiles).toMatchObject([{ scoreBasisPoints: 5833, verificationLevel: 3 }]);
  expect(marketEvents.map(event => event.payload)).toMatchObject([
    { case: 'organizationRatingChanged', value: {} }, { case: 'organizationRatingChanged', value: {} },
  ]);
  expect(await showcase.listOrganizationShowcases({ minVerificationLevel: 4 }, CUSTOMER)).toMatchObject({ organizations: [] });
  const { changes, page } = await client.listOrganizationRatingChanges({ page: { pageSize: 1 } }, SUPPLIER);
  expect(changes).toMatchObject([{
    previousScoreBasisPoints: 4444, previousVerificationLevel: 3, reason: RatingChangeReason.REVIEW_PUBLISHED,
    scoreBasisPoints: 5833, verificationLevel: 3,
  }]);
  expect(page?.nextPageToken).toBeTruthy();
  expect((await client.listOrganizationRatingChanges({}, SUPPLIER)).changes).toHaveLength(5);
  const restored = await createTestEngine({ storage });
  const restoredClient = createClient(OrganizationRatingService, createEngineTransport(restored.engine, true));
  expect((await restoredClient.getOrganizationRating({ organizationId }, CUSTOMER)).profiles).toEqual(profiles);
  expect((await restoredClient.listOrganizationRatingChanges({}, SUPPLIER)).changes).toHaveLength(5);
});
