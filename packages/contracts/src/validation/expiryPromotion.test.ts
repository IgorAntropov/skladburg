import { create } from '@bufbuild/protobuf';
import { MethodOptions_IdempotencyLevel } from '@bufbuild/protobuf/wkt';
import {
  expect,
  it,
} from 'vitest';

import { WarehouseExpiryPromotionService } from '../gen/wms/v1/expiry_promotion_pb';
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
