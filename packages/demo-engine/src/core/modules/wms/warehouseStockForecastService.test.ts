import { create } from '@bufbuild/protobuf';
import {
  timestampFromMs,
  timestampMs,
} from '@bufbuild/protobuf/wkt';
import {
  createClient,
  createRouterTransport,
} from '@connectrpc/connect';
import {
  BaseUnit,
  ProductSchema,
} from '@skladburg/contracts/catalog/v1/catalog';
import { ErrorCode } from '@skladburg/contracts/common/v1/error';
import { SUPPORT_SESSION_HEADER } from '@skladburg/contracts/runtime';
import {
  SupportAccessSection,
  SupportAccessStatus,
  SupportAuditAction,
  SupportAuditOutcome,
} from '@skladburg/contracts/support/v1/support_access';
import {
  HandlingUnitKind,
  StockMovementKind,
  StockStatus,
  WarehouseStockService,
} from '@skladburg/contracts/wms/v1/stock';
import {
  WarehouseStockForecastService,
  WarehouseStockForecastSource,
  WarehouseStockForecastState,
} from '@skladburg/contracts/wms/v1/warehouse_stock_forecast';
import {
  expect,
  it,
} from 'vitest';

import type { IModuleRuntime } from '../moduleRuntime';

import { getStartOfDayInstant } from '../../calendar/index';
import {
  createEngine,
  createEngineWithTasks,
} from '../../engine/createEngine';
import {
  createEngineTransport,
  createFakeRealTime,
  createSpyStorage,
  createTestEngine,
} from '../../engine/testing/engineHarness';
import { SEED_WORLD_START_MS } from '../../seed/seedConfig';
import {
  SeedOrganizationId,
  SeedUserId,
  SeedWarehouseId,
} from '../../seed/seedIds';
import { createSeedSnapshotWithTopology } from '../../seed/seedSnapshotWithTopology';
import { seedWarehouseStockForecast } from '../../seed/seedWarehouseStockForecast';
import { WAREHOUSE_STOCK_FORECAST_DEMO } from '../../seed/warehouseStockForecastDemo';
import { TABLE_DEFINITIONS } from '../../state/index';
import { createTestSupportAccessSession } from '../../state/testRecords';
import {
  addTestMember,
  callAs,
  captureError,
  readErrorDetail,
} from '../testing/moduleHarness';
import { createTestRuntime } from '../testing/testRuntime';
import {
  readStockBalance,
  recordStockMovement,
} from './stockRecords';
import { createWarehouseStockForecastService } from './warehouseStockForecastService';

const { cellId, documentNumber, linkId, productId, supplierProductId, tenantId, warehouseId } = WAREHOUSE_STOCK_FORECAST_DEMO;
const OWNER = callAs(SeedUserId.ADMIN_1, tenantId);
const FOREIGN = callAs(SeedUserId.ADMIN_2, SeedOrganizationId.SUPPLIER_1);
const OTHER_WAREHOUSE = SeedWarehouseId.CUSTOMER_1_WAREHOUSE_2;

it('seeds the ordinary browser world once, reads it after restart and restores it after reset', async () => {
  const realTime = createFakeRealTime();
  const storage = createSpyStorage();
  const options = { epoch: 'forecast', isDemoWarehouseEnabled: true, realTime, storage };
  const engine = await createEngine(options);
  const transport = createEngineTransport(engine, true);
  const forecast = createClient(WarehouseStockForecastService, transport);
  const stock = createClient(WarehouseStockService, transport);
  const commitCount = storage.commits.length;

  const request = { warehouseId };
  const initial = await forecast.getWarehouseStockForecast(request, OWNER);
  expect(initial.forecast).toMatchObject({
    availableQuantityBase: 240_000n,
    baseUnit: BaseUnit.GRAM,
    consumedQuantityBase: 3_360_000n,
    coverageDaysHundredths: 200n,
    dailyForecastQuantityBase: 120_000n,
    historyFrom: { day: 14, month: 9, year: 2026 },
    historyUntilExclusive: { day: 12, month: 10, year: 2026 },
    observedDays: 28,
    productId,
    productName: 'Яблоки Голден, 1 сорт',
    seasonFactorPermille: 1_000,
    source: WarehouseStockForecastSource.DEMO_HISTORY,
    state: WarehouseStockForecastState.READY,
    timeZone: 'Europe/Moscow',
    weekdayFactorPermille: 1_000,
  });
  const asOf = initial.forecast?.asOf;
  expect(asOf === undefined ? undefined : timestampMs(asOf)).toBe(SEED_WORLD_START_MS);
  expect(await forecast.getWarehouseStockForecast({ ...request, productId }, OWNER)).toEqual(initial);
  const initialSnapshot = await storage.load();
  if (initialSnapshot === undefined) {
    throw new Error('Missing saved demo world');
  }
  const rawLink = initialSnapshot.collections.productLinks.get(linkId);
  expect(rawLink === undefined ? undefined : TABLE_DEFINITIONS.productLinks.decode(rawLink)).toMatchObject({
    customerOrganizationId: tenantId, customerProductId: productId, supplierProductId,
  });
  expect(seedWarehouseStockForecast(initialSnapshot)).toBe(initialSnapshot);
  const opening = (await stock.listStockMovements(request, OWNER)).movements
    .filter(movement => movement.sourceDocumentNumber === documentNumber);
  expect(opening).toHaveLength(1);
  expect(opening[0]).toMatchObject({
    kind: StockMovementKind.OPENING_BALANCE, lines: [{ batch: { productId }, quantityBase: 240_000n }], toCellId: cellId,
  });
  expect(storage.commits).toHaveLength(commitCount);

  const restarted = await createEngine(options);
  const resumed = createClient(WarehouseStockForecastService, createEngineTransport(restarted, true));
  expect(await resumed.getWarehouseStockForecast(request, OWNER)).toEqual(initial);
  realTime.advance(getStartOfDayInstant({ day: 13, month: 10, year: 2026 }, 'Europe/Moscow') - SEED_WORLD_START_MS);
  const { forecast: shifted } = await resumed.getWarehouseStockForecast(request, OWNER);
  expect(shifted).toMatchObject({
    availableQuantityBase: 240_000n,
    consumedQuantityBase: 3_220_000n,
    historyFrom: { day: 15, month: 9, year: 2026 },
    observedDays: 27,
    state: WarehouseStockForecastState.INSUFFICIENT_HISTORY,
  });
  expect(shifted?.dailyForecastQuantityBase).toBeUndefined();
  expect(shifted?.coverageDaysHundredths).toBeUndefined();
  await restarted.reset('forecast-reset');
  expect(await resumed.getWarehouseStockForecast(request, OWNER)).toEqual(initial);
}, 20_000);

it('reads the live eligible balance and ignores reserved, expired, defective and quarantined lines', async () => {
  const seed = await createSeedSnapshotWithTopology(undefined);
  const storage = createSpyStorage(seedWarehouseStockForecast(seed));
  let runtime: IModuleRuntime | undefined;
  const engine = await createEngineWithTasks({ epoch: 'forecast-reserved', realTime: createFakeRealTime(), storage }, (current) => {
    runtime = current;
    return [];
  });
  if (runtime === undefined) {
    throw new Error('Missing warehouse runtime');
  }
  const active = runtime;
  const transport = createEngineTransport(engine, true);
  const forecast = createClient(WarehouseStockForecastService, transport);
  const stock = createClient(WarehouseStockService, transport);
  await active.command((transaction) => {
    const [record] = transaction.listBy('stockBalances', 'scopeId', warehouseId);
    if (record === undefined) {
      throw new Error('Missing opening balance');
    }
    const reserved = readStockBalance(record, tenantId, active.errors);
    for (const line of reserved.lines) {
      line.status = StockStatus.RESERVED;
    }
    recordStockMovement(transaction, active, SeedUserId.ADMIN_1, reserved, {
      fromCellId: reserved.cellId,
      kind: StockMovementKind.RESERVE,
      sourceDocumentNumber: 'FORECAST-RESERVE-TEST',
    });
  });
  expect((await forecast.getWarehouseStockForecast({ warehouseId }, OWNER)).forecast).toMatchObject({
    availableQuantityBase: 0n, coverageDaysHundredths: 0n, dailyForecastQuantityBase: 120_000n, observedDays: 28,
  });
  const records = [
    { batchNumber: 'TODAY', expiresOn: { day: 12, month: 10, year: 2026 }, quantityBase: 12_000n, status: StockStatus.AVAILABLE },
    { batchNumber: 'PAST', expiresOn: { day: 11, month: 10, year: 2026 }, quantityBase: 120_000n, status: StockStatus.AVAILABLE },
    { batchNumber: 'DEFECTIVE', quantityBase: 60_000n, status: StockStatus.DEFECTIVE },
    { batchNumber: 'HOLD', quantityBase: 30_000n, status: StockStatus.QUARANTINE },
  ];
  await stock.postOpeningStock({
    cellId,
    idempotencyKey: 'f0000000-0000-4000-8000-000000000001',
    kind: HandlingUnitKind.PALLET,
    lines: records.map(record => ({ ...record, productId })),
    sourceDocumentNumber: 'FORECAST-TEST',
    sscc: '000000000000000017',
    warehouseId,
  }, OWNER);
  expect((await forecast.getWarehouseStockForecast({ warehouseId }, OWNER)).forecast).toMatchObject({
    availableQuantityBase: 12_000n, coverageDaysHundredths: 10n, dailyForecastQuantityBase: 120_000n,
  });
  await active.command((transaction) => {
    const warehouse = transaction.get('warehouses', warehouseId);
    if (warehouse === undefined) {
      throw new Error('Missing warehouse fixture');
    }
    transaction.put('warehouses', { ...warehouse, isWmsEnabled: false });
  });
  const { forecast: disabled } = await forecast.getWarehouseStockForecast({ warehouseId }, OWNER);
  expect(disabled).toMatchObject({ observedDays: 0, productId, state: WarehouseStockForecastState.WMS_UNAVAILABLE });
  expect(disabled?.availableQuantityBase).toBeUndefined();
  expect(disabled?.coverageDaysHundredths).toBeUndefined();
});

it('does not backfill a saved world or expose a supplier product through an owned warehouse', async () => {
  const seed = await createSeedSnapshotWithTopology(undefined);
  const storage = createSpyStorage(seed);
  const engine = await createEngine({ epoch: 'forecast-old', isDemoWarehouseEnabled: true, realTime: createFakeRealTime(), storage });
  const forecast = createClient(WarehouseStockForecastService, createEngineTransport(engine, true));
  expect((await forecast.getWarehouseStockForecast({ warehouseId }, OWNER)).forecast).toBeUndefined();
  const request = { productId: supplierProductId, warehouseId };
  const absent = { productId, warehouseId };
  const [foreignProduct, missingProduct, foreignWarehouse] = await Promise.all([
    captureError(forecast.getWarehouseStockForecast(request, OWNER)),
    captureError(forecast.getWarehouseStockForecast(absent, OWNER)),
    captureError(forecast.getWarehouseStockForecast(request, FOREIGN)),
  ]);
  const foreignDetail = readErrorDetail(foreignProduct);
  const missingDetail = readErrorDetail(missingProduct);
  expect(foreignDetail.params).toEqual(missingDetail.params);
  expect([foreignDetail.code, missingDetail.code]).toEqual([ErrorCode.NOT_FOUND, ErrorCode.NOT_FOUND]);
  expect(readErrorDetail(foreignWarehouse).code).toBe(ErrorCode.NOT_FOUND);
  expect((await storage.load())?.collections.productLinks.has(linkId)).toBe(false);
});

it('checks the current inventory grant on each read and keeps data out of a different warehouse', async () => {
  const harness = createTestRuntime();
  const { runtime } = harness;
  const transport = createRouterTransport(({ service }) => {
    service(WarehouseStockForecastService, createWarehouseStockForecastService(runtime));
  });
  const client = createClient(WarehouseStockForecastService, transport);
  const viewer = await addTestMember(harness, { organizationId: tenantId, permissions: ['inventory_view'], warehouseIds: [warehouseId] });
  const warehouseViewer = await addTestMember(harness, {
    organizationId: tenantId, permissions: ['warehouse_view'], warehouseIds: [warehouseId],
  });
  await runtime.command((transaction) => {
    transaction.put('products', create(ProductSchema, { baseUnit: BaseUnit.GRAM, id: productId, tenantId }));
  });
  const viewerOptions = callAs(viewer, tenantId);
  const request = { productId, warehouseId };
  expect((await client.getWarehouseStockForecast(request, viewerOptions)).forecast).toMatchObject({
    availableQuantityBase: 0n, observedDays: 0, state: WarehouseStockForecastState.INSUFFICIENT_HISTORY,
  });
  const forbidden = [
    captureError(client.getWarehouseStockForecast({ productId, warehouseId: OTHER_WAREHOUSE }, viewerOptions)),
    captureError(client.getWarehouseStockForecast(request, callAs(warehouseViewer, tenantId))),
  ];
  expect((await Promise.all(forbidden)).map(error => readErrorDetail(error).code)).toEqual([
    ErrorCode.PERMISSION_DENIED, ErrorCode.PERMISSION_DENIED,
  ]);
  await runtime.command((transaction) => {
    for (const membership of transaction.listBy('memberships', 'userId', viewer)) {
      transaction.delete('memberships', membership.id);
    }
  });
  expect(readErrorDetail(await captureError(client.getWarehouseStockForecast(request, viewerOptions))).code)
    .toBe(ErrorCode.MEMBERSHIP_REQUIRED);
});

it('audits reads in an active WMS support session', async () => {
  const seed = await createSeedSnapshotWithTopology(undefined);
  const snapshot = seedWarehouseStockForecast(seed);
  const storage = createSpyStorage(snapshot);
  const staffId = SeedUserId.OPERATOR_SUPPORT_ENGINEER;
  const session = createTestSupportAccessSession(
    'f0000000-0000-4000-8000-000000000003', tenantId, staffId, SupportAccessStatus.ACTIVE,
    { expiresAt: timestampFromMs(snapshot.meta.worldTimeMs + 60_000), section: SupportAccessSection.WAREHOUSES },
  );
  await storage.commit({
    deletes: {},
    meta: snapshot.meta,
    puts: { supportAccessSessions: new Map([[session.id, TABLE_DEFINITIONS.supportAccessSessions.encode(session)]]) },
  });
  const { engine } = await createTestEngine({ storage });
  const client = createClient(WarehouseStockForecastService, createEngineTransport(engine, true));
  const headers = new Headers(callAs(staffId, tenantId).headers);
  headers.set(SUPPORT_SESSION_HEADER, session.id);
  expect((await client.getWarehouseStockForecast({ warehouseId }, { headers })).forecast?.coverageDaysHundredths).toBe(200n);
  const saved = await storage.load();
  const entries = [...(saved?.collections.supportAuditEntries.values() ?? [])].map(TABLE_DEFINITIONS.supportAuditEntries.decode);
  expect(entries).toEqual([
    expect.objectContaining({
      action: SupportAuditAction.READ,
      method: 'wms.v1.WarehouseStockForecastService/GetWarehouseStockForecast',
      outcome: SupportAuditOutcome.ALLOWED,
    }),
  ]);
});
