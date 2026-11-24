import { create } from '@bufbuild/protobuf';
import { MethodOptions_IdempotencyLevel } from '@bufbuild/protobuf/wkt';
import {
  expect,
  it,
} from 'vitest';

import { ReputationService } from '../gen/reputation/v1/reputation_pb';
import { getMethodAccess } from '../runtime/methodAccess';
import { collectViolations } from './collectViolations';

const ID = '80000011-0000-4000-8000-000000000000';

it('requires a valid complete role-specific review and a retry key', () => {
  const { input } = ReputationService.method.createDealReview;
  const request = create(input, {
    dealId: ID,
    idempotencyKey: ID,
    ratings: { value: { case: 'supplier', value: { documents: 3, quality: 5, timeliness: 1 } } },
    targetOrganizationId: ID,
  });
  expect(collectViolations(input, request)).toEqual([]);

  request.ratings = create(input, { ratings: {} }).ratings;
  expect(collectViolations(input, request)).not.toEqual([]);

  request.ratings = create(input, { ratings: { value: { case: 'carrier', value: { punctuality: 6 } } } }).ratings;
  request.idempotencyKey = '';
  expect(collectViolations(input, request).map(({ fieldPath }) => fieldPath)).toEqual(expect.arrayContaining([
    'idempotency_key', 'ratings.carrier.cargo_safety', 'ratings.carrier.punctuality',
  ]));
});

it('separates membership context, publication permission and the read-only showcase', () => {
  const { createDealReview, getDealReviewContext, listOrganizationReviews } = ReputationService.method;
  expect(getMethodAccess(getDealReviewContext)?.requirement.case).toBe('member');
  expect(getMethodAccess(createDealReview)?.requirement).toMatchObject({ case: 'permission', value: { name: 'review_create' } });
  expect(getMethodAccess(listOrganizationReviews)?.requirement).toMatchObject({ case: 'permission', value: { name: 'network_view' } });
  expect(getDealReviewContext.idempotency).toBe(MethodOptions_IdempotencyLevel.NO_SIDE_EFFECTS);
  expect(listOrganizationReviews.idempotency).toBe(MethodOptions_IdempotencyLevel.NO_SIDE_EFFECTS);
  expect(collectViolations(listOrganizationReviews.input, create(listOrganizationReviews.input, {
    organizationId: ID, page: { pageSize: 201 },
  })).map(({ fieldPath }) => fieldPath)).toContain('page.page_size');
});
