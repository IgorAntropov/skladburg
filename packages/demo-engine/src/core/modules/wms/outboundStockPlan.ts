import type {
  Deal,
  DealLine,
} from '@skladburg/contracts/deal/v1/deal';
import type { StockBalance } from '@skladburg/contracts/wms/v1/stock';

import type { CalendarDateValue } from '../../calendar/index';
import type { IStateReader } from '../../state/index';
import type { IModuleRuntime } from '../moduleRuntime';

import {
  compareCalendarDates,
  toCalendarDate,
} from '../../calendar/index';
import { compareIds } from '../../state/table';
import { describeAvailableUnit } from './outboundAvailability';
import { selectWholeUnits } from './outboundSelection';
import { readStockBalance } from './stockRecords';

export type OutboundDemandLineValue = Pick<DealLine, 'listingId' | 'quantity'>;

type OutboundPlanValue
  = | { balances: StockBalance[]; kind: 'ready' }
    | { index: number; kind: 'missing' }
    | { kind: 'unavailable' };

interface UnitCandidateValue {
  balance: StockBalance;
  expiresOn: CalendarDateValue | undefined;
  id: string;
  quantity: bigint;
}

const compareCandidates = (current: UnitCandidateValue, prev: UnitCandidateValue): number => {
  if (current.expiresOn !== undefined && prev.expiresOn !== undefined) {
    return compareCalendarDates(current.expiresOn, prev.expiresOn) || compareIds(current.id, prev.id);
  }
  return Number(current.expiresOn === undefined) - Number(prev.expiresOn === undefined) || compareIds(current.id, prev.id);
};

export const planOutboundStock = (
  reader: IStateReader,
  runtime: Pick<IModuleRuntime, 'errors'>,
  deal: Pick<Deal, 'supplierOrganizationId'> & { desiredDate?: CalendarDateValue | undefined },
  warehouseId: string,
  lines: readonly OutboundDemandLineValue[],
  worldTimeMs: number,
  batchId?: string,
): OutboundPlanValue => {
  const { desiredDate, supplierOrganizationId: tenantId } = deal;
  const warehouse = reader.get('warehouses', warehouseId);
  if (warehouse?.tenantId !== tenantId || desiredDate === undefined) {
    throw runtime.errors.internal();
  }

  const today = toCalendarDate(worldTimeMs, warehouse.timeZone);
  const date = compareCalendarDates(today, desiredDate) > 0 ? today : desiredDate;
  const demands = new Map<string, { index: number; quantity: bigint }>();
  for (const [index, line] of lines.entries()) {
    const listing = reader.get('listings', line.listingId);
    if (listing?.tenantId !== tenantId) {
      throw runtime.errors.internal();
    }
    const current = demands.get(listing.productId);
    demands.set(listing.productId, { index: current?.index ?? index, quantity: (current?.quantity ?? 0n) + line.quantity });
  }

  const candidates = new Map<string, UnitCandidateValue[]>();
  for (const record of reader.listBy('stockBalances', 'scopeId', warehouseId)) {
    const balance = readStockBalance(record, tenantId, runtime.errors);
    if (batchId !== undefined && balance.lines.some(line => line.batch?.id !== batchId)) {
      continue;
    }
    const unit = describeAvailableUnit(balance, date);
    if (unit !== undefined && demands.has(unit.productId)) {
      const units = candidates.get(unit.productId) ?? [];
      units.push({ balance, expiresOn: unit.expiresOn, id: record.id, quantity: unit.quantity });
      candidates.set(unit.productId, units);
    }
  }

  const selected: StockBalance[] = [];
  for (const [productId, demand] of demands) {
    const units = (candidates.get(productId) ?? []).sort(compareCandidates);
    const selection = selectWholeUnits(units.map(unit => unit.quantity), demand.quantity);
    if (selection === null) {
      return { kind: 'unavailable' };
    }
    if (selection === undefined) {
      return { index: demand.index, kind: 'missing' };
    }

    for (const index of selection) {
      const unit = units[index];
      if (unit === undefined) {
        throw runtime.errors.internal();
      }
      selected.push(unit.balance);
    }
  }

  return { balances: selected, kind: 'ready' };
};
