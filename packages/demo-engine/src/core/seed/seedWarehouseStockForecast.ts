import {
  clone,
  create,
} from '@bufbuild/protobuf';
import {
  BaseUnit,
  ProductSchema,
} from '@skladburg/contracts/catalog/v1/catalog';
import { ReplenishmentPolicySchema } from '@skladburg/contracts/wms/v1/replenishment_policy';
import {
  HandlingUnitKind,
  PostOpeningStockRequestSchema,
  StockStatus,
} from '@skladburg/contracts/wms/v1/stock';

import type { EngineSnapshotValue } from '../ports/index';

import {
  addCalendarDays,
  toCalendarDate,
} from '../calendar/index';
import { createDomainErrors } from '../errors/index';
import { rub } from '../modules/deals/dealRules';
import {
  applyOpeningStockPlan,
  planOpeningStock,
} from '../modules/wms/openingStockPlan';
import { writeReplenishmentPolicy } from '../modules/wms/replenishmentPolicyRecords';
import { createRandom } from '../ports/index';
import { createEngineState } from '../state/index';
import {
  SeedOrganizationId,
  SeedUserId,
} from './seedIds';
import { WAREHOUSE_STOCK_FORECAST_DEMO } from './warehouseStockForecastDemo';

export const seedWarehouseStockForecast = (snapshot: EngineSnapshotValue): EngineSnapshotValue => {
  const seed = WAREHOUSE_STOCK_FORECAST_DEMO;
  const state = createEngineState(snapshot);
  if (state.read.get('productLinks', seed.linkId) !== undefined) {
    return snapshot;
  }

  const supplier = state.read.get('products', seed.supplierProductId);
  const warehouse = state.read.get('warehouses', seed.warehouseId);
  const { worldTimeMs, ...meta } = snapshot.meta;
  const errors = createDomainErrors(createRandom(meta.traceRandomState));
  if (supplier?.tenantId !== SeedOrganizationId.SUPPLIER_1 || supplier.baseUnit !== BaseUnit.GRAM
    || supplier.shelfLifeDays <= 0 || warehouse?.tenantId !== seed.tenantId
    || !warehouse.isWmsEnabled || state.read.get('products', seed.productId) !== undefined) {
    throw errors.internal();
  }

  const random = createRandom(meta.randomState);
  const outcome = state.transact(worldTimeMs, (transaction) => {
    const product = clone(ProductSchema, supplier);
    product.id = seed.productId;
    product.isDiscountForbidden = false;
    product.minPrice = undefined;
    product.sku = seed.productId;
    product.tenantId = seed.tenantId;
    product.version = 1n;
    transaction.put('products', product);
    transaction.put('productLinks', {
      customerOrganizationId: seed.tenantId,
      customerProductId: seed.productId,
      id: seed.linkId,
      isCreatedFromDeal: false,
      supplierOrganizationId: supplier.tenantId,
      supplierProductId: supplier.id,
    });
    writeReplenishmentPolicy(transaction, create(ReplenishmentPolicySchema, {
      organizationId: seed.tenantId,
      productId: seed.productId,
      settings: { orderBudget: rub(5_796_000n), safetyStockDays: 1, targetStockDays: 6 },
      version: 1n,
      warehouseId: seed.warehouseId,
    }));
    const plan = planOpeningStock(transaction, errors, seed.tenantId, seed.warehouseId, [create(PostOpeningStockRequestSchema, {
      cellId: seed.cellId,
      kind: HandlingUnitKind.PALLET,
      lines: [{
        batchNumber: seed.documentNumber,
        expiresOn: addCalendarDays(toCalendarDate(worldTimeMs, warehouse.timeZone), supplier.shelfLifeDays),
        productId: seed.productId,
        quantityBase: 240_000n,
        status: StockStatus.AVAILABLE,
      }],
      sourceDocumentNumber: seed.documentNumber,
      sscc: seed.sscc,
      warehouseId: seed.warehouseId,
    })]);
    applyOpeningStockPlan(transaction, { errors, outbox: { add: (): void => undefined }, random }, {
      organizationId: seed.tenantId, user: { id: SeedUserId.ADMIN_1 },
    }, plan);
  }, () => ({ ...meta, randomState: random.getState() }));
  const changeSet = outcome.changeSet;
  if (changeSet === undefined) {
    throw errors.internal();
  }

  const collections = { ...snapshot.collections };
  for (const name of ['products', 'productLinks', 'replenishmentPolicies', 'stockBalances', 'stockBatches', 'stockMovements'] as const) {
    collections[name] = new Map([...collections[name], ...(changeSet.puts[name] ?? [])]);
  }
  return { ...snapshot, collections, meta: changeSet.meta };
};
