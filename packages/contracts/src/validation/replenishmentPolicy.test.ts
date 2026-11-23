import { create } from '@bufbuild/protobuf';
import {
  expect,
  it,
} from 'vitest';

import { ReplenishmentPolicyService } from '../gen/wms/v1/replenishment_policy_pb';
import { getMethodAccess } from '../runtime/methodAccess';
import { collectViolations } from './collectViolations';

const request = {
  idempotencyKey: '3f2b8c1e-5a47-4d9b-8e21-7c6a90b4d151',
  productId: '3f2b8c1e-5a47-4d9b-8e21-7c6a90b4d152',
  warehouseId: '3f2b8c1e-5a47-4d9b-8e21-7c6a90b4d153',
};

it('requires a policy version and explicit consent or withdrawal for automatic approval', () => {
  const update = ReplenishmentPolicyService.method.setReplenishmentAutoApproval;
  expect(getMethodAccess(update)?.requirement).toMatchObject({ case: 'permission', value: { name: 'auto_order_manage' } });
  expect(collectViolations(update.input, create(update.input, request)).map(violation => violation.fieldPath)).toEqual(
    expect.arrayContaining(['expected_version', 'is_enabled']),
  );
  expect(collectViolations(update.input, create(update.input, { ...request, expectedVersion: 1n, isEnabled: true }))).toEqual([]);
  expect(collectViolations(update.input, create(update.input, { ...request, expectedVersion: 1n, isEnabled: false }))).toEqual([]);
  expect(collectViolations(update.input, create(update.input, { ...request, expectedVersion: 0n, isEnabled: true })))
    .toContainEqual(expect.objectContaining({ fieldPath: 'expected_version' }));
});
