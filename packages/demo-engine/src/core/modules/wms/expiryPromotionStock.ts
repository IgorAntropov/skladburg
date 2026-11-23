import type { CalendarDate } from '@skladburg/contracts/common/v1/date';
import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';

import { StockStatus } from '@skladburg/contracts/wms/v1/stock';

import type { CalendarDateValue } from '../../calendar/index';
import type { IDomainErrors } from '../../errors/index';
import type { IStateReader } from '../../state/index';

import { compareCalendarDates } from '../../calendar/index';
import { compareIds } from '../../state/table';
import { describeAvailableUnit } from './outboundAvailability';
import { readStockBalance } from './stockRecords';

export interface ExpiryPromotionBatchValue {
  batchId: string;
  batchNumber: string;
  expiresOn: CalendarDate;
  productId: string;
  quantityBase: bigint;
  units: PromotionUnitValue[];
}

interface PromotionUnitValue {
  id: string;
  quantityBase: bigint;
  version: number;
}

export const readExpiryPromotionBatches = (
  reader: IStateReader,
  errors: IDomainErrors,
  warehouse: Warehouse,
  today: CalendarDateValue,
): ExpiryPromotionBatchValue[] => {
  const { id, tenantId } = warehouse;
  const batches = new Map<string, ExpiryPromotionBatchValue>();
  for (const record of reader.listBy('stockBalances', 'scopeId', id)) {
    const balance = readStockBalance(record, tenantId, errors);
    const unitBatchId = balance.lines[0]?.batch?.id;
    const unit = balance.lines.every(line => line.batch?.id === unitBatchId) ? describeAvailableUnit(balance, today) : undefined;
    for (const { batch, quantityBase, status } of balance.lines) {
      if (batch?.expiresOn === undefined || status !== StockStatus.AVAILABLE || quantityBase <= 0n) {
        continue;
      }
      if (batch.tenantId !== tenantId) {
        throw errors.internal();
      }
      let entry = batches.get(batch.id);
      if (entry === undefined) {
        entry = {
          batchId: batch.id, batchNumber: batch.number, expiresOn: batch.expiresOn, productId: batch.productId, quantityBase: 0n, units: [],
        };
        batches.set(batch.id, entry);
      }
      entry.quantityBase += quantityBase;
    }
    const entry = unitBatchId === undefined ? undefined : batches.get(unitBatchId);
    if (entry !== undefined && unit !== undefined && balance.handlingUnit !== undefined) {
      entry.units.push({ id: record.id, quantityBase: unit.quantity, version: balance.handlingUnit.version });
    }
  }

  for (const { units } of batches.values()) {
    units.sort((current, prev) => compareIds(current.id, prev.id));
  }
  return [...batches.values()].sort((current, prev) =>
    compareCalendarDates(current.expiresOn, prev.expiresOn) || compareIds(current.batchId, prev.batchId));
};
