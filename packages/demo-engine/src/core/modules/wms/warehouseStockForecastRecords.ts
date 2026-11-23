import type { Product } from '@skladburg/contracts/catalog/v1/catalog';
import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';

import { StockStatus } from '@skladburg/contracts/wms/v1/stock';

import type { CalendarDateValue } from '../../calendar/index';
import type { IDomainErrors } from '../../errors/index';
import type { IStateReader } from '../../state/index';

import { compareCalendarDates } from '../../calendar/index';
import { readStockBalance } from './stockRecords';

export const readForecastAvailableQuantity = (
  read: IStateReader,
  errors: IDomainErrors,
  warehouse: Warehouse,
  product: Product,
  today: CalendarDateValue,
): bigint => {
  let quantityBase = 0n;
  for (const record of read.listBy('stockBalances', 'scopeId', warehouse.id)) {
    for (const line of readStockBalance(record, warehouse.tenantId, errors).lines) {
      const { batch } = line;
      if (batch?.productId !== product.id || line.status !== StockStatus.AVAILABLE
        || (batch.expiresOn !== undefined && compareCalendarDates(batch.expiresOn, today) < 0)) {
        continue;
      }
      if (batch.tenantId !== warehouse.tenantId || batch.baseUnit !== product.baseUnit || line.quantityBase < 0n) {
        throw errors.internal();
      }
      quantityBase += line.quantityBase;
    }
  }
  return quantityBase;
};
