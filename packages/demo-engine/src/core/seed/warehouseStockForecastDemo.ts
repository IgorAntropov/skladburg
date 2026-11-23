import { timestampMs } from '@bufbuild/protobuf/wkt';
import { StockMovementKind } from '@skladburg/contracts/wms/v1/stock';

import type { CalendarDateValue } from '../calendar/index';
import type { IDomainErrors } from '../errors/index';
import type { IStateReader } from '../state/index';

import {
  addCalendarDays,
  formatCalendarDateIso,
  getIsoWeekday,
  toCalendarDate,
} from '../calendar/index';
import { readStockMovement } from '../modules/wms/stockRecords';
import {
  SeedOrganizationId,
  SeedWarehouseId,
} from './seedIds';

export const WAREHOUSE_STOCK_FORECAST_DAYS = 28;

export const WAREHOUSE_STOCK_FORECAST_DEMO = {
  cellId: '8f000002-0000-4000-8000-000000000009',
  documentNumber: 'DEMO-FORECAST-01',
  linkId: '8e000006-0000-4000-8000-000000000002',
  productId: '8e000006-0000-4000-8000-000000000001',
  sscc: '098910000000000012',
  supplierProductId: 'd0010001-0000-4000-8000-000000000000',
  tenantId: SeedOrganizationId.CUSTOMER_1,
  warehouseId: SeedWarehouseId.CUSTOMER_1_WAREHOUSE_1,
} as const;

const createDemoHistory = (start: CalendarDateValue): ReadonlyMap<string, bigint> => {
  const history = new Map<string, bigint>();
  for (let offset = -WAREHOUSE_STOCK_FORECAST_DAYS; offset < 0; offset += 1) {
    const date = addCalendarDays(start, offset);
    history.set(formatCalendarDateIso(date), getIsoWeekday(date) <= 5 ? 140_000n : 70_000n);
  }
  return history;
};

export const readWarehouseStockForecastDemo = (
  reader: IStateReader,
  errors: IDomainErrors,
  productId: string | undefined,
  tenantId: string,
  warehouseId: string,
  timeZone: string,
): undefined | { history: ReadonlyMap<string, bigint>; productId: string } => {
  const seed = WAREHOUSE_STOCK_FORECAST_DEMO;
  if (tenantId !== seed.tenantId || warehouseId !== seed.warehouseId || (productId !== undefined && productId !== seed.productId)) {
    return undefined;
  }

  const link = reader.get('productLinks', seed.linkId);
  if (link?.customerOrganizationId !== tenantId || link.customerProductId !== seed.productId
    || link.supplierProductId !== seed.supplierProductId) {
    return undefined;
  }

  for (const record of reader.listBy('stockMovements', 'scopeId', warehouseId)) {
    const movement = readStockMovement(record, tenantId, errors);
    if (movement.kind === StockMovementKind.OPENING_BALANCE && movement.sourceDocumentNumber === seed.documentNumber
      && movement.handlingUnit?.sscc === seed.sscc && movement.occurredAt !== undefined
      && movement.lines.some(line => line.batch?.productId === seed.productId)) {
      return {
        history: createDemoHistory(toCalendarDate(timestampMs(movement.occurredAt), timeZone)),
        productId: seed.productId,
      };
    }
  }
  return undefined;
};
