import type { Product } from '@skladburg/contracts/catalog/v1/catalog';
import type { Deal } from '@skladburg/contracts/deal/v1/deal';
import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';
import type { ReceivingTask } from '@skladburg/contracts/wms/v1/receiving';

import { timestampMs } from '@bufbuild/protobuf/wkt';
import { DeliveryMethod } from '@skladburg/contracts/catalog/v1/showcase';
import { DealStatus } from '@skladburg/contracts/deal/v1/deal';
import { ReceivingTaskStatus } from '@skladburg/contracts/wms/v1/receiving';

import type { CalendarDateValue } from '../../calendar/index';
import type { IDomainErrors } from '../../errors/index';
import type { IStateReader } from '../../state/index';

import {
  compareCalendarDates,
  isCalendarDateExisting,
  toCalendarDate,
} from '../../calendar/index';
import { compareIds } from '../../state/index';
import { readTripForDeal } from '../logistics/tripRecords';
import { readInboundTask } from './inboundTaskRecords';

export interface ReplenishmentArrivalValue {
  arrivalAtMs: number;
  daysUntilArrival: number;
  dealId: string;
  quantityBase: bigint;
}

interface ReplenishmentInboundValue {
  arrivals: readonly ReplenishmentArrivalValue[];
  hasPendingReceipt: boolean;
}

const readArrivalTime = (reader: IStateReader, warehouse: Warehouse, deal: Deal): number | undefined => {
  if (deal.deliveryMethod === DeliveryMethod.CUSTOMER || deal.deliveryMethod === DeliveryMethod.SUPPLIER) {
    return deal.deadlines?.arrivalDueAt === undefined ? undefined : timestampMs(deal.deadlines.arrivalDueAt);
  }
  if (deal.deliveryMethod === DeliveryMethod.EXCHANGE) {
    const trip = readTripForDeal(reader, deal.id);
    const delivery = trip?.transportOrder?.delivery;
    const arrivalAt = trip?.assignment?.arrivalAt;
    if (trip?.customerOrganizationId === warehouse.tenantId && trip.supplierOrganizationId === deal.supplierOrganizationId
      && delivery?.warehouseId === warehouse.id && delivery.organizationId === warehouse.tenantId
      && trip.arrivedAt === undefined && arrivalAt !== undefined) {
      return timestampMs(arrivalAt);
    }
  }
  return undefined;
};

const readLineLimits = (deal: Deal, task: ReceivingTask, product: Product): Map<string, bigint> => {
  const dealLines = new Map(deal.lines.map(line => [line.id, line]));
  const limits = new Map<string, bigint>();
  for (const line of task.orderLines) {
    const dealLine = dealLines.get(line.dealLineId);
    if (line.productId !== product.id || line.baseUnit !== product.baseUnit || line.quantityBase <= 0n
      || dealLine === undefined || dealLine.productSnapshot?.baseUnit !== product.baseUnit || dealLine.quantity <= 0n) {
      continue;
    }

    limits.set(line.dealLineId, line.quantityBase < dealLine.quantity ? line.quantityBase : dealLine.quantity);
  }
  return limits;
};

const readManifestQuantity = (
  task: ReceivingTask, limits: ReadonlyMap<string, bigint>, arrivalDate: CalendarDateValue, hasShelfLife: boolean,
): bigint => {
  const remaining = new Map(limits);
  let quantityBase = 0n;
  for (const unit of task.expectedUnits) {
    for (const batch of unit.batches) {
      const left = remaining.get(batch.dealLineId) ?? 0n;
      const expiresOn = batch.expiresOn;
      const isUsable = expiresOn === undefined
        ? !hasShelfLife
        : isCalendarDateExisting(expiresOn) && compareCalendarDates(expiresOn, arrivalDate) >= 0;
      if (left > 0n && batch.quantityBase > 0n && isUsable) {
        const included = batch.quantityBase < left ? batch.quantityBase : left;
        quantityBase += included;
        remaining.set(batch.dealLineId, left - included);
      }
    }
  }
  return quantityBase;
};

export const readReplenishmentInbound = (
  reader: IStateReader, errors: IDomainErrors, warehouse: Warehouse, product: Product, nowMs: number,
): ReplenishmentInboundValue => {
  const arrivals: ReplenishmentArrivalValue[] = [];
  let hasPendingReceipt = false;
  if (product.tenantId !== warehouse.tenantId) {
    return { arrivals, hasPendingReceipt };
  }

  const today = toCalendarDate(nowMs, warehouse.timeZone);
  for (const record of reader.listBy('warehouseInbound', 'scopeId', warehouse.id)) {
    if (record.lookupKey !== warehouse.tenantId) {
      continue;
    }

    const deal = reader.get('deals', record.id);
    if (deal?.customerOrganizationId !== warehouse.tenantId || deal.shipToWarehouseId !== warehouse.id) {
      continue;
    }

    const isInTransit = deal.status === DealStatus.SHIPPED || deal.status === DealStatus.IN_TRANSIT;
    const isAtWarehouse = deal.status === DealStatus.ARRIVED || deal.status === DealStatus.ACCEPTING || deal.status === DealStatus.CLAIM;
    if (!isInTransit && !isAtWarehouse) {
      continue;
    }

    const task = readInboundTask(record, errors);
    const limits = readLineLimits(deal, task, product);
    if (limits.size === 0 || task.status === ReceivingTaskStatus.RECONCILED) {
      continue;
    }
    if (isAtWarehouse || task.receivedUnits.length > 0 || task.status !== ReceivingTaskStatus.UNSPECIFIED) {
      hasPendingReceipt = true;
      continue;
    }

    const arrivalAtMs = readArrivalTime(reader, warehouse, deal);
    if (arrivalAtMs === undefined || arrivalAtMs <= nowMs) {
      continue;
    }

    const arrivalDate = toCalendarDate(arrivalAtMs, warehouse.timeZone);
    const quantityBase = readManifestQuantity(task, limits, arrivalDate, product.shelfLifeDays > 0);
    if (quantityBase > 0n) {
      arrivals.push({ arrivalAtMs, daysUntilArrival: compareCalendarDates(arrivalDate, today), dealId: deal.id, quantityBase });
    }
  }
  return { arrivals: arrivals.sort((current, next) => compareIds(current.dealId, next.dealId)), hasPendingReceipt };
};
