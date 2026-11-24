import type { Deal } from '@skladburg/contracts/deal/v1/deal';
import type {
  StockBalance,
  StockMovementKind as StockMovementKindValue,
} from '@skladburg/contracts/wms/v1/stock';

import {
  clone,
  create,
  equals,
} from '@bufbuild/protobuf';
import { PickingTaskSchema } from '@skladburg/contracts/wms/v1/picking';
import {
  StockBalanceSchema,
  StockMovementKind,
  StockStatus,
} from '@skladburg/contracts/wms/v1/stock';

import type { IStateTransaction } from '../../state/index';
import type { IModuleRuntime } from '../moduleRuntime';

import { failDealValidation } from '../deals/dealRules';
import { saveOutboundTask } from './outboundRecords';
import { planOutboundStock } from './outboundStockPlan';
import {
  publishStockAvailabilityChanged,
  readStockBalance,
  recordStockMovement,
} from './stockRecords';

export const applyOutboundMovement = (
  transaction: IStateTransaction,
  runtime: IModuleRuntime,
  deal: Deal,
  actorUserId: string,
  current: StockBalance,
  kind: StockMovementKindValue,
): StockBalance => {
  const next = clone(StockBalanceSchema, current);
  if (next.handlingUnit === undefined || next.handlingUnit.version >= 2_147_483_647) {
    throw runtime.errors.internal();
  }

  next.handlingUnit.version += 1;
  const isShipment = kind === StockMovementKind.SHIPMENT;
  if (isShipment) {
    next.cellId = '';
    next.lines = [];
  }
  else {
    for (const line of next.lines) {
      line.status = kind === StockMovementKind.RESERVE ? StockStatus.RESERVED : StockStatus.AVAILABLE;
    }
  }

  recordStockMovement(transaction, runtime, actorUserId, next, {
    dealId: deal.id,
    fromCellId: current.cellId,
    isEventDeferred: true,
    kind,
    lines: isShipment ? current.lines : undefined,
    sourceDocumentNumber: String(deal.number),
  });
  return next;
};

export const reserveOutboundStock = (
  transaction: IStateTransaction,
  runtime: IModuleRuntime,
  deal: Deal,
  actorUserId: string,
  batchId?: string,
): void => {
  const warehouseId = deal.shipFromWarehouseId;
  if (!runtime.wmsOutboundWarehouseIds?.has(warehouseId)) {
    return;
  }
  if (transaction.get('warehouseOutbound', deal.id) !== undefined) {
    throw runtime.errors.internal();
  }

  const tenantId = deal.supplierOrganizationId;
  const plan = planOutboundStock(transaction, runtime, deal, warehouseId, deal.lines, transaction.worldTimeMs, batchId);
  if (plan.kind === 'unavailable') {
    throw runtime.errors.unavailable();
  }
  if (plan.kind === 'missing') {
    return failDealValidation(runtime.errors, `lines[${String(plan.index)}].quantity`, 'deal.quantity.unavailable');
  }
  const selected = plan.balances;
  const units = selected.map(balance => applyOutboundMovement(transaction, runtime, deal, actorUserId, balance, StockMovementKind.RESERVE));
  saveOutboundTask(transaction, runtime, create(PickingTaskSchema, { dealId: deal.id, id: deal.id, units, warehouseId }), tenantId, false);
  publishStockAvailabilityChanged(transaction, runtime, warehouseId, tenantId);
};

export const readReservedUnits = (
  transaction: IStateTransaction,
  runtime: IModuleRuntime,
  units: readonly StockBalance[],
  warehouseId: string,
  tenantId: string,
): StockBalance[] => units.map((reserved) => {
  const record = transaction.get('stockBalances', reserved.handlingUnit?.id ?? '');
  if (record?.scopeId !== warehouseId) {
    throw runtime.errors.internal();
  }
  const balance = readStockBalance(record, tenantId, runtime.errors);
  if (!equals(StockBalanceSchema, balance, reserved)) {
    throw runtime.errors.internal();
  }
  return balance;
});
