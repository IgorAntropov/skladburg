import { create } from '@bufbuild/protobuf';
import { MethodOptions_IdempotencyLevel } from '@bufbuild/protobuf/wkt';
import {
  expect,
  it,
} from 'vitest';

import { OrganizationRatingService } from '../gen/reputation/v1/organization_rating_pb';
import { getMethodAccess } from '../runtime/methodAccess';
import { collectViolations } from './collectViolations';

it('publishes rating aggregates and a self-scoped history through read-only methods', () => {
  const { getOrganizationRating, listOrganizationRatingChanges } = OrganizationRatingService.method;
  expect(getOrganizationRating).toBeDefined();
  expect(listOrganizationRatingChanges).toBeDefined();
  for (const method of [getOrganizationRating, listOrganizationRatingChanges]) {
    expect(getMethodAccess(method)?.requirement).toMatchObject({ case: 'permission', value: { name: 'network_view' } });
    expect(method.idempotency).toBe(MethodOptions_IdempotencyLevel.NO_SIDE_EFFECTS);
  }
  expect(listOrganizationRatingChanges.input.fields.map(field => field.localName)).toEqual(['page']);
  expect(collectViolations(getOrganizationRating.input, create(getOrganizationRating.input)).map(violation => violation.fieldPath))
    .toEqual(['organization_id']);
});
