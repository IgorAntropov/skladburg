import type {
  Interceptor,
  ServiceImpl,
} from '@connectrpc/connect';
import type { Product } from '@skladburg/contracts/catalog/v1/catalog';
import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';

import { create } from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import {
  GetWarehouseStockForecastResponseSchema,
  type WarehouseStockForecast,
  WarehouseStockForecastSchema,
  WarehouseStockForecastService,
  WarehouseStockForecastSource,
  WarehouseStockForecastState,
} from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';

import type { EngineRequestHandler } from '../../router/engineRouter';
import type { IModuleRuntime } from '../moduleRuntime';

import {
  addCalendarDays,
  toCalendarDate,
} from '../../calendar/index';
import {
  createContextFetchHandler,
  createPathDispatcher,
  createServiceRouter,
} from '../../router/engineRouter';
import {
  readWarehouseStockForecastDemo,
  WAREHOUSE_STOCK_FORECAST_DAYS,
} from '../../seed/warehouseStockForecastDemo';
import {
  calculateWarehouseStockForecast,
  FORECAST_NEUTRAL_FACTOR_PERMILLE,
} from './warehouseStockForecast';
import { readForecastAvailableQuantity } from './warehouseStockForecastRecords';

const projectWarehouseStockForecast = (
  runtime: IModuleRuntime,
  warehouse: Warehouse,
  product: Product,
  history: ReadonlyMap<string, bigint> | undefined,
): WarehouseStockForecast => {
  const nowMs = runtime.getWorldTimeMs();
  const today = toCalendarDate(nowMs, warehouse.timeZone);
  const common = {
    asOf: timestampFromMs(nowMs),
    baseUnit: product.baseUnit,
    historyFrom: addCalendarDays(today, -WAREHOUSE_STOCK_FORECAST_DAYS),
    historyUntilExclusive: today,
    productId: product.id,
    productName: product.name,
    timeZone: warehouse.timeZone,
  };
  if (!warehouse.isWmsEnabled) {
    return create(WarehouseStockForecastSchema, { ...common, state: WarehouseStockForecastState.WMS_UNAVAILABLE });
  }

  const availableQuantityBase = readForecastAvailableQuantity(runtime.read, runtime.errors, warehouse, product, today);
  const forecast = calculateWarehouseStockForecast(today, availableQuantityBase, history);
  const amounts = [
    availableQuantityBase, forecast.consumedQuantityBase, forecast.dailyForecastQuantityBase, forecast.coverageDaysHundredths,
  ];
  if (amounts.some(amount => amount !== undefined && BigInt.asIntN(64, amount) !== amount)) {
    throw runtime.errors.internal();
  }
  const factorPermille = forecast.dailyForecastQuantityBase === undefined ? undefined : FORECAST_NEUTRAL_FACTOR_PERMILLE;
  return create(WarehouseStockForecastSchema, {
    ...common,
    ...forecast,
    availableQuantityBase,
    seasonFactorPermille: factorPermille,
    source: history === undefined ? WarehouseStockForecastSource.UNSPECIFIED : WarehouseStockForecastSource.DEMO_HISTORY,
    weekdayFactorPermille: factorPermille,
  });
};

export const createWarehouseStockForecastService = (runtime: IModuleRuntime): ServiceImpl<typeof WarehouseStockForecastService> => ({
  getWarehouseStockForecast: (request, context) => {
    const { errors, guard, read } = runtime;
    const { getWarehouseStockForecast } = WarehouseStockForecastService.method;
    const { organizationId } = guard.guardPermissionCall(read, getWarehouseStockForecast, request, context.requestHeader);
    const warehouse = read.get('warehouses', request.warehouseId);
    if (warehouse?.tenantId !== organizationId) {
      throw errors.notFound(EntityKind.WAREHOUSE);
    }

    const demo = readWarehouseStockForecastDemo(read, errors, request.productId, organizationId, warehouse.id, warehouse.timeZone);
    const productId = request.productId ?? demo?.productId;
    if (productId === undefined) {
      return create(GetWarehouseStockForecastResponseSchema);
    }
    const product = read.get('products', productId);
    if (product?.tenantId !== organizationId) {
      throw errors.notFound(EntityKind.PRODUCT);
    }
    return create(GetWarehouseStockForecastResponseSchema, {
      forecast: projectWarehouseStockForecast(runtime, warehouse, product, demo?.history),
    });
  },
});

export const createWarehouseStockForecastHandler = (runtime: IModuleRuntime, supportAudit: Interceptor): EngineRequestHandler => {
  const router = createServiceRouter(runtime.errors, supportAudit);
  router.service(WarehouseStockForecastService, createWarehouseStockForecastService(runtime));
  return createContextFetchHandler(createPathDispatcher(router.handlers));
};
