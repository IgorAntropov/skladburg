import { create } from '@bufbuild/protobuf';
import { MethodOptions_IdempotencyLevel } from '@bufbuild/protobuf/wkt';
import {
  expect,
  it,
} from 'vitest';

import {
  ExpiryPromotionDecision,
  WarehouseExpiryPromotionService,
} from '../gen/wms/v1/expiry_promotion_pb';
import { getMethodAccess } from '../runtime/methodAccess';
import { collectViolations } from './collectViolations';

const WAREHOUSE_ID = '80000011-0000-4000-8000-000000000000';

it('declares a read-only promotion projection with required warehouse and bounded pagination', () => {
  const method = WarehouseExpiryPromotionService.method.listWarehouseExpiryPromotions;
  expect(method.idempotency).toBe(MethodOptions_IdempotencyLevel.NO_SIDE_EFFECTS);
  expect(getMethodAccess(method)?.requirement).toMatchObject({ case: 'permission', value: { name: 'promotion_view' } });
  expect(collectViolations(method.input, create(method.input, { warehouseId: WAREHOUSE_ID }))).toEqual([]);
  expect(collectViolations(method.input, create(method.input, { warehouseId: 'invalid' }))).toEqual([
    expect.objectContaining({ fieldPath: 'warehouse_id' }),
  ]);
  expect(collectViolations(method.input, create(method.input, {
    page: { pageSize: 201 },
    warehouseId: WAREHOUSE_ID,
  }))).toEqual([
    expect.objectContaining({ fieldPath: 'page.page_size' }),
  ]);
});

it('requires an authorized, versioned supplier decision', () => {
  const method = WarehouseExpiryPromotionService.method.decideExpiryPromotion;
  expect(getMethodAccess(method)?.requirement).toMatchObject({ case: 'permission', value: { name: 'promotion_edit' } });
  const request = create(method.input, {
    batchId: WAREHOUSE_ID,
    decision: ExpiryPromotionDecision.APPROVED,
    expectedVersion: 0n,
    idempotencyKey: WAREHOUSE_ID,
    proposalToken: 'a'.repeat(64),
    warehouseId: WAREHOUSE_ID,
  });
  expect(collectViolations(method.input, request)).toEqual([]);
  request.decision = ExpiryPromotionDecision.UNSPECIFIED;
  request.proposalToken = '';
  expect(collectViolations(method.input, request).map(violation => violation.fieldPath))
    .toEqual(expect.arrayContaining(['decision', 'proposal_token']));
});

it('binds the purchase to a quote, a destination and the ordinary deal approval limit', () => {
  const { getExpiryPromotion, orderExpiryPromotion: method } = WarehouseExpiryPromotionService.method;
  expect(getExpiryPromotion.idempotency).toBe(MethodOptions_IdempotencyLevel.NO_SIDE_EFFECTS);
  expect(getMethodAccess(method)?.requirement).toMatchObject({
    case: 'permission', value: { limitField: 'expected_goods_total', name: 'deal_approve' },
  });
  const request = create(method.input, {
    expectedGoodsTotal: { amountMinor: 3_735_840n, currencyCode: 'RUB' },
    expectedTotal: { amountMinor: 5_000_000n, currencyCode: 'RUB' },
    idempotencyKey: WAREHOUSE_ID,
    promotionId: WAREHOUSE_ID,
    quoteToken: 'b'.repeat(64),
    warehouseId: WAREHOUSE_ID,
  });
  expect(collectViolations(method.input, request)).toEqual([]);
  request.expectedGoodsTotal = undefined;
  request.warehouseId = '';
  expect(collectViolations(method.input, request).map(violation => violation.fieldPath))
    .toEqual(expect.arrayContaining(['expected_goods_total', 'warehouse_id']));
});
