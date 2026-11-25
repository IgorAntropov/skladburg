import {
  create,
  toBinary,
} from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import {
  type Client,
  createClient,
} from '@connectrpc/connect';
import {
  RoleAssignmentSchema,
  RoleSchema,
} from '@skladburg/contracts/access/v1/access';
import { ShowcaseService } from '@skladburg/contracts/catalog/v1/showcase';
import { ErrorCode } from '@skladburg/contracts/common/v1/error';
import {
  DealSchema,
  DealService,
  DealSource,
  DealStatus,
} from '@skladburg/contracts/deal/v1/deal';
import { NotificationService } from '@skladburg/contracts/notification/v1/notification';
import {
  ProfileKind,
  WarehouseSchema,
} from '@skladburg/contracts/organization/v1/organization';
import {
  ExpiryPromotionAvailability,
  ExpiryPromotionBlockReason,
  ExpiryPromotionDecision,
  ExpiryPromotionForecastSource,
  ExpiryPromotionState,
  type ListWarehouseExpiryPromotionsResponse,
  WarehouseExpiryPromotionService,
} from '@skladburg/contracts/wms/v1/expiry_promotion';
import {
  HandlingUnitKind,
  type StockBalance,
  StockMovementKind,
  StockMovementSchema,
  StockStatus,
  WarehouseStockService,
} from '@skladburg/contracts/wms/v1/stock';
import {
  expect,
  it,
} from 'vitest';

import type { EngineSnapshotValue } from '../../ports/index';
import type { IModuleRuntime } from '../moduleRuntime';

import {
  createEngine,
  createEngineWithTasks,
} from '../../engine/createEngine';
import {
  createEngineTransport,
  createFakeRealTime,
  createSpyStorage,
  type FakeRealTimeValue,
} from '../../engine/testing/engineHarness';
import { SEED_WORLD_START_MS } from '../../seed/seedConfig';
import {
  SeedOrganizationId,
  SeedUserId,
  SeedWarehouseId,
} from '../../seed/seedIds';
import { createSeedSnapshotWithTopology } from '../../seed/seedSnapshotWithTopology';
import { nextUuid } from '../catalog/testing/catalogFixtures';
import { setTestProfileRating } from '../reputation/testing/profileRatingFixture';
import {
  addTestMember,
  callAs,
  captureError,
  createModuleHarness,
  readErrorDetail,
} from '../testing/moduleHarness';
import {
  readStockBalance,
  recordStockMovement,
} from './stockRecords';

const PRODUCT_ID = 'd0010002-0000-4000-8000-000000000000';
const LISTING_ID = 'd1010002-0000-4000-8000-000000000000';
const BATCH_NUMBER = 'S1-002-EXP-DEMO-WMS-01';
const warehouseId = SeedWarehouseId.SUPPLIER_1_WAREHOUSE_2;
const tenantId = SeedOrganizationId.SUPPLIER_1;
const SUPPLIER = callAs(SeedUserId.ADMIN_2, tenantId);
const FIRST_HISTORY_DAY = Date.UTC(2026, 8, 13, 21);
const TODAY_START = Date.UTC(2026, 9, 11, 21);

interface ExpiryPromotionFixtureValue {
  client: Client<typeof WarehouseExpiryPromotionService>;
  deals: Client<typeof DealService>;
  notifications: Client<typeof NotificationService>;
  realTime: FakeRealTimeValue;
  runtime: IModuleRuntime;
  showcase: Client<typeof ShowcaseService>;
  stock: Client<typeof WarehouseStockService>;
}

const createExpiryPromotionFixture = async (snapshot: EngineSnapshotValue | undefined): Promise<ExpiryPromotionFixtureValue> => {
  let runtime: IModuleRuntime | undefined;
  const realTime = createFakeRealTime();
  const engine = await createEngineWithTasks({
    epoch: 'expiry-promotion-fixture', isDemoWarehouseEnabled: true, realTime, storage: createSpyStorage(snapshot),
  }, (current) => {
    runtime = current;
    return [];
  });
  if (runtime === undefined) {
    throw new Error('Missing warehouse runtime');
  }
  const transport = createEngineTransport(engine, true);
  return {
    client: createClient(WarehouseExpiryPromotionService, transport),
    deals: createClient(DealService, transport),
    notifications: createClient(NotificationService, transport),
    realTime,
    runtime,
    showcase: createClient(ShowcaseService, transport),
    stock: createClient(WarehouseStockService, transport),
  };
};

const getGalaBalances = (runtime: IModuleRuntime): StockBalance[] => runtime.read.listBy('stockBalances', 'scopeId', warehouseId)
  .map(record => readStockBalance(record, tenantId, runtime.errors))
  .filter(balance => balance.lines.some(line => line.batch?.productId === PRODUCT_ID));

const readGalaRows = async ({ client }: ExpiryPromotionFixtureValue): Promise<ListWarehouseExpiryPromotionsResponse['items']> =>
  (await client.listWarehouseExpiryPromotions({ page: { pageSize: 100 }, warehouseId }, SUPPLIER))
    .items.filter(item => item.productId === PRODUCT_ID);

it('rejects a stale supplier proposal and records a refusal without advertising it', async () => {
  const fixture = await createExpiryPromotionFixture(undefined);
  const { client, runtime, showcase } = fixture;
  await runtime.command((transaction) => {
    setTestProfileRating(transaction, tenantId, ProfileKind.SUPPLIER, 8450);
  });
  const customer = callAs(SeedUserId.ADMIN_1, SeedOrganizationId.CUSTOMER_1);
  const ranking = { page: { pageSize: 200 }, rankByRating: true };
  const initialShowcase = await showcase.listShowcaseListings(ranking, customer);
  const initialRatings = runtime.read.list('profileRatings');
  expect(initialShowcase.listings[0]?.supplier).toMatchObject({ organizationId: tenantId, ratingBasisPoints: 8450 });
  const [risk] = await readGalaRows(fixture);
  if (risk?.offer === undefined) {
    throw new Error('Missing offer');
  }
  const request = {
    batchId: risk.batchId,
    decision: ExpiryPromotionDecision.REJECTED,
    expectedVersion: 0n,
    idempotencyKey: nextUuid(),
    proposalToken: risk.offer.proposalToken,
    warehouseId,
  };
  const stale = await captureError(client.decideExpiryPromotion({ ...request, proposalToken: '0'.repeat(64) }, SUPPLIER));
  expect(readErrorDetail(stale).params).toMatchObject({
    case: 'validationFailed', value: { violations: [expect.objectContaining({ ruleId: 'promotion.terms_changed' })] },
  });
  const notifications = runtime.read.list('notifications').length;
  await client.decideExpiryPromotion(request, SUPPLIER);
  expect((await readGalaRows(fixture))[0]).toMatchObject({ decision: ExpiryPromotionDecision.REJECTED, decisionVersion: 1n });
  expect(runtime.read.list('notifications')).toHaveLength(notifications);
  expect(runtime.read.list('profileRatings')).toEqual(initialRatings);
  expect(await showcase.listShowcaseListings(ranking, customer)).toEqual(initialShowcase);
}, 20_000);

it('notifies a returning customer once and reserves the exact batch only on supplier confirmation', async () => {
  const fixture = await createExpiryPromotionFixture(undefined);
  const { client, deals, notifications, runtime } = fixture;
  const customerOrganizationId = SeedOrganizationId.CUSTOMER_1;
  const customer = callAs(SeedUserId.ADMIN_1, customerOrganizationId);
  const destinationId = SeedWarehouseId.CUSTOMER_1_WAREHOUSE_1;
  const competingOrganizationId = SeedOrganizationId.CUSTOMER_2;
  const competitor = callAs(SeedUserId.ADMIN_5, competingOrganizationId);
  const competingWarehouseId = nextUuid();
  const previousCompetingWarehouseId = nextUuid();
  await runtime.command((transaction) => {
    const destination = transaction.get('warehouses', destinationId);
    if (destination === undefined) {
      throw new Error('Missing fixture destination');
    }
    transaction.put('warehouses', create(WarehouseSchema, { ...destination, id: competingWarehouseId, tenantId: competingOrganizationId }));
    transaction.put('warehouses', create(WarehouseSchema, {
      ...destination, id: previousCompetingWarehouseId, mapNodeId: nextUuid(), tenantId: competingOrganizationId,
    }));
    for (const [organizationId, warehouse] of [
      [customerOrganizationId, destinationId], [competingOrganizationId, previousCompetingWarehouseId],
    ]) {
      transaction.put('deals', create(DealSchema, {
        customerOrganizationId: organizationId,
        id: nextUuid(),
        lines: [{ listingId: LISTING_ID, quantity: 480_000n }],
        shipToWarehouseId: warehouse,
        status: DealStatus.CLOSED,
        supplierOrganizationId: tenantId,
      }));
    }
  });
  const [risk] = await readGalaRows(fixture);
  if (risk?.offer === undefined) {
    throw new Error('Missing offer');
  }
  const decision = {
    batchId: risk.batchId,
    decision: ExpiryPromotionDecision.APPROVED,
    expectedVersion: 0n,
    idempotencyKey: nextUuid(),
    proposalToken: risk.offer.proposalToken,
    warehouseId,
  };
  expect(await client.decideExpiryPromotion(decision, SUPPLIER)).toMatchObject({ decisionVersion: 1n });
  expect(await client.decideExpiryPromotion(decision, SUPPLIER)).toMatchObject({ decisionVersion: 1n });

  const notices = (await notifications.listNotifications({}, customer)).notifications.flatMap(({ params }) =>
    params.case === 'expiryPromotionAvailable' ? [params.value] : []);
  expect(notices).toHaveLength(1);
  const promotionId = notices[0]?.promotionId ?? '';
  const offer = await client.getExpiryPromotion({ promotionId }, customer);
  expect(offer.availability).toBe(ExpiryPromotionAvailability.READY);
  const quote = offer.quotes.find(quote => quote.warehouseId === destinationId);
  const competingOffer = await client.getExpiryPromotion({ promotionId }, competitor);
  const competingQuote = competingOffer.quotes.find(quote => quote.warehouseId === competingWarehouseId);
  expect(competingQuote).toBeDefined();
  expect(competingOffer.quotes.map(quote => quote.warehouseId)).not.toContain(previousCompetingWarehouseId);
  expect(quote?.delivery?.goodsTotal?.amountMinor).toBe(3_735_840n);
  if (quote?.delivery?.goodsTotal === undefined || quote.delivery.total === undefined) {
    throw new Error('Missing offer quote');
  }
  const order = {
    expectedGoodsTotal: quote.delivery.goodsTotal,
    expectedTotal: quote.delivery.total,
    idempotencyKey: nextUuid(),
    promotionId,
    quoteToken: quote.quoteToken,
    warehouseId: destinationId,
  };
  const [first, replay] = await Promise.all([
    client.orderExpiryPromotion(order, customer),
    client.orderExpiryPromotion({ ...order, idempotencyKey: nextUuid() }, customer),
  ]);
  expect(first.dealId).toBe(replay.dealId);
  const competingError = await captureError(client.orderExpiryPromotion({
    ...order, idempotencyKey: nextUuid(), quoteToken: competingQuote?.quoteToken ?? '', warehouseId: competingWarehouseId,
  }, competitor));
  expect(readErrorDetail(competingError)).toMatchObject({
    code: ErrorCode.VALIDATION_FAILED,
    params: { case: 'validationFailed', value: { violations: [expect.objectContaining({ ruleId: 'promotion.already_ordered' })] } },
  });
  expect(await client.getExpiryPromotion({ promotionId }, competitor)).toMatchObject({
    activeDealId: '', availability: ExpiryPromotionAvailability.ORDERED, quotes: [],
  });
  expect(runtime.read.get('warehouseOutbound', first.dealId)).toBeUndefined();
  const { deal } = await deals.getDeal({ dealId: first.dealId }, SUPPLIER);
  expect(deal).toMatchObject({ shipFromWarehouseId: warehouseId, source: DealSource.PROMOTION, status: DealStatus.SUBMITTED });
  const confirmation = {
    dealId: first.dealId, expectedVersion: deal?.version ?? 0, goodsTotal: quote.delivery.goodsTotal, shipFromWarehouseId: warehouseId,
  };
  const wrongOrigin = await captureError(deals.confirmDeal({
    ...confirmation, idempotencyKey: nextUuid(), shipFromWarehouseId: SeedWarehouseId.SUPPLIER_1_WAREHOUSE_1,
  }, SUPPLIER));
  expect(readErrorDetail(wrongOrigin).code).toBe(ErrorCode.VALIDATION_FAILED);

  const ordinaryId = nextUuid();
  const { deal: draft } = await deals.createDealDraft({
    dealId: ordinaryId, desiredDate: quote.delivery.etaDate, idempotencyKey: nextUuid(),
    lines: [{ listingId: LISTING_ID, quantity: 480_000n }], shipFromCityId: quote.delivery.shipFromCityId,
    shipToWarehouseId: competingWarehouseId, supplierOrganizationId: tenantId,
  }, competitor);
  const { deal: submitted } = await deals.submitDeal({
    dealId: ordinaryId, expectedVersion: draft?.version ?? 0, goodsTotal: draft?.goodsTotal, idempotencyKey: nextUuid(),
  }, competitor);
  const { deal: ordinary } = await deals.confirmDeal({
    dealId: ordinaryId, expectedVersion: submitted?.version ?? 0, goodsTotal: submitted?.goodsTotal,
    idempotencyKey: nextUuid(), shipFromWarehouseId: warehouseId,
  }, SUPPLIER);
  expect(getGalaBalances(runtime).flatMap(balance => balance.lines.filter(line => line.status === StockStatus.RESERVED))
    .map(line => line.batch?.id)).toEqual([risk.batchId]);
  const soldStock = await captureError(deals.confirmDeal({ ...confirmation, idempotencyKey: nextUuid() }, SUPPLIER));
  expect(readErrorDetail(soldStock).params).toMatchObject({
    case: 'validationFailed', value: { violations: [expect.objectContaining({ ruleId: 'promotion.terms_changed' })] },
  });
  expect(runtime.read.get('warehouseOutbound', first.dealId)).toBeUndefined();
  await deals.cancelDeal({ dealId: ordinaryId, expectedVersion: ordinary?.version ?? 0, idempotencyKey: nextUuid(),
    reason: 'Не нужна поставка' }, competitor);

  await runtime.command((transaction) => {
    const competingBalance = getGalaBalances(runtime).find(balance => balance.lines.every(line => line.batch?.id !== risk.batchId));
    if (competingBalance?.handlingUnit === undefined || quote.delivery?.etaDate === undefined) {
      throw new Error('Missing alternative stock for FEFO');
    }
    for (const line of competingBalance.lines) {
      if (line.batch !== undefined) {
        line.batch.expiresOn = quote.delivery.etaDate;
      }
    }
    recordStockMovement(transaction, runtime, SeedUserId.ADMIN_2, competingBalance, {
      fromCellId: competingBalance.cellId, kind: StockMovementKind.TRANSFER, sourceDocumentNumber: 'DEMO-FEFO-TEST',
    });
  });
  const confirmed = await deals.confirmDeal({
    ...confirmation,
    idempotencyKey: nextUuid(),
  }, SUPPLIER);
  expect(confirmed.deal?.status).toBe(DealStatus.AGREED);
  expect(getGalaBalances(runtime).flatMap(balance => balance.lines.filter(line => line.status === StockStatus.RESERVED))
    .map(line => line.batch?.id)).toEqual([risk.batchId]);
  await deals.cancelDeal({
    dealId: first.dealId, expectedVersion: confirmed.deal?.version ?? 0, idempotencyKey: nextUuid(), reason: 'Не нужна поставка',
  }, customer);
  const released = await client.getExpiryPromotion({ promotionId }, competitor);
  expect(released.availability).toBe(ExpiryPromotionAvailability.READY);
  expect(released.quotes[0]?.quoteToken).not.toBe(competingQuote?.quoteToken);
}, 20_000);

interface DatedMovementValue {
  kind: StockMovementKind;
  occurredAtMs: number;
  quantityBase: bigint;
}

const addHistory = async (runtime: IModuleRuntime, movements: readonly DatedMovementValue[]): Promise<void> => {
  const batch = getGalaBalances(runtime)[0]?.lines[0]?.batch;
  if (batch === undefined) {
    throw new Error('Missing physical Gala batch');
  }
  await runtime.command((transaction) => {
    for (const { kind, occurredAtMs, quantityBase } of movements) {
      const id = runtime.random.uuid();
      const movement = create(StockMovementSchema, {
        id,
        kind,
        lines: [{ batch, quantityBase, status: StockStatus.RESERVED }],
        occurredAt: timestampFromMs(occurredAtMs),
        tenantId,
        warehouseId,
      });
      transaction.put('stockMovements', {
        bytes: toBinary(StockMovementSchema, movement), id, lookupKey: String(occurredAtMs), scopeId: warehouseId,
      });
    }
  });
};

it('opens a separate 480 kg Gala batch with the short expiry using the existing stock', async () => {
  const engine = await createEngine({
    epoch: 'expiry-promotion-seed',
    isDemoWarehouseEnabled: true,
    realTime: createFakeRealTime(),
    storage: createSpyStorage(),
  });
  const stock = createClient(WarehouseStockService, createEngineTransport(engine, true));
  const first = await stock.listStockBalances({ page: { pageSize: 100 }, warehouseId }, SUPPLIER);
  const next = await stock.listStockBalances({ page: { pageSize: 100, pageToken: first.page?.nextPageToken }, warehouseId }, SUPPLIER);
  const gala = [...first.balances, ...next.balances].flatMap(balance => balance.lines.filter(line => line.batch?.productId === PRODUCT_ID));
  expect(gala.find(line => line.quantityBase === 480_000n)?.batch?.expiresOn).toMatchObject({ day: 16, month: 10, year: 2026 });
  expect(gala.reduce((total, line) => total + line.quantityBase, 0n)).toBe(5_760_000n);
}, 20_000);

it('quotes the seeded Gala batch in the ordinary worker and keeps the snapshot unchanged on repeat and restart', async () => {
  const storage = createSpyStorage();
  const options = { epoch: 'expiry-promotion-quote', isDemoWarehouseEnabled: true, realTime: createFakeRealTime(), storage };
  const engine = await createEngine(options);
  const client = createClient(WarehouseExpiryPromotionService, createEngineTransport(engine, true));
  const commits = storage.commits.length;
  const snapshot = await storage.load();
  const request = { page: { pageSize: 100 }, warehouseId };

  const result = await client.listWarehouseExpiryPromotions(request, SUPPLIER);
  expect(result).toMatchObject({
    isWmsEnabled: true, localDate: { day: 12, month: 10, year: 2026 }, timeZone: 'Europe/Moscow', warehouseId,
  });
  const gala = result.items.find(item => item.productId === PRODUCT_ID);
  expect(gala).toMatchObject({
    availableQuantityBase: 480_000n,
    batchNumber: BATCH_NUMBER,
    dailyForecastQuantityBase: 100_000n,
    daysUntilExpiry: 4,
    expiresOn: { day: 16, month: 10, year: 2026 },
    forecastSource: ExpiryPromotionForecastSource.DEMO_HISTORY,
    observedDays: 28,
    offer: {
      discountBasisPoints: 2_000,
      goodsTotal: { amountMinor: 3_735_840n, currencyCode: 'RUB' },
      minPrice: { amountMinor: 7_783n },
      proposedPrice: { amountMinor: 7_783n },
      quantityBase: 480_000n,
      tierPrice: { amountMinor: 9_400n },
    },
    sellThroughDays: 5n,
    state: ExpiryPromotionState.OFFER_READY,
  });
  expect(gala?.offer?.proposalToken).toMatch(/^[0-9a-f]{64}$/);
  expect(await client.listWarehouseExpiryPromotions(request, SUPPLIER)).toEqual(result);
  expect(storage.commits).toHaveLength(commits);
  expect(await storage.load()).toEqual(snapshot);

  const reopened = await createEngine(options);
  const resumed = createClient(WarehouseExpiryPromotionService, createEngineTransport(reopened, true));
  expect(await resumed.listWarehouseExpiryPromotions(request, SUPPLIER)).toEqual(result);
}, 20_000);

it('keeps the saved world free of the expiry fixture until reset even when the WMS has to be prepared', async () => {
  const seed = await createSeedSnapshotWithTopology(undefined);
  const engine = await createEngine({
    epoch: 'expiry-promotion-saved', isDemoWarehouseEnabled: true, realTime: createFakeRealTime(), storage: createSpyStorage(seed),
  });
  const client = createClient(WarehouseExpiryPromotionService, createEngineTransport(engine, true));
  const request = { page: { pageSize: 100 }, warehouseId };
  const beforeReset = await client.listWarehouseExpiryPromotions(request, SUPPLIER);
  expect(beforeReset.items.filter(item => item.productId === PRODUCT_ID)).toMatchObject([{
    availableQuantityBase: 5_760_000n,
    expiresOn: { day: 10, month: 1, year: 2027 },
    forecastSource: ExpiryPromotionForecastSource.UNSPECIFIED,
    state: ExpiryPromotionState.INSUFFICIENT_HISTORY,
  }]);

  await engine.reset('expiry-promotion-reset');
  const afterReset = await client.listWarehouseExpiryPromotions(request, SUPPLIER);
  expect(afterReset.items.find(item => item.productId === PRODUCT_ID)?.state).toBe(ExpiryPromotionState.OFFER_READY);
}, 20_000);

it('expires the fixed demo history at local midnight and reports the past expiry separately', async () => {
  const fixture = await createExpiryPromotionFixture(undefined);
  const nextLocalMidnight = Date.UTC(2026, 9, 12, 21);
  fixture.realTime.advance(nextLocalMidnight - SEED_WORLD_START_MS - 1);
  expect((await readGalaRows(fixture))[0]?.state).toBe(ExpiryPromotionState.OFFER_READY);
  fixture.realTime.advance(1);
  const [shifted] = await readGalaRows(fixture);
  expect(shifted).toMatchObject({
    daysUntilExpiry: 3,
    forecastSource: ExpiryPromotionForecastSource.DEMO_HISTORY,
    observedDays: 27,
    state: ExpiryPromotionState.INSUFFICIENT_HISTORY,
  });
  expect(shifted?.dailyForecastQuantityBase).toBeUndefined();
  expect(shifted?.sellThroughDays).toBeUndefined();
  expect(shifted?.offer).toBeUndefined();
  const expiredAt = Date.UTC(2026, 9, 16, 21);
  fixture.realTime.advance(expiredAt - nextLocalMidnight - 1);
  expect((await readGalaRows(fixture))[0]).toMatchObject({ daysUntilExpiry: 0, state: ExpiryPromotionState.INSUFFICIENT_HISTORY });
  fixture.realTime.advance(1);
  const [expired] = await readGalaRows(fixture);
  expect(expired).toMatchObject({ daysUntilExpiry: -1, state: ExpiryPromotionState.EXPIRED });
  expect(expired?.offer).toBeUndefined();
});

it('uses actual shipments in the 28 completed days and skips risk when the rounded time equals the expiry horizon', async () => {
  const fixture = await createExpiryPromotionFixture(undefined);
  await addHistory(fixture.runtime, [
    { kind: StockMovementKind.OPENING_BALANCE, occurredAtMs: FIRST_HISTORY_DAY - 1, quantityBase: 4_000_000n },
    { kind: StockMovementKind.SHIPMENT, occurredAtMs: FIRST_HISTORY_DAY - 1, quantityBase: 2_000_000n },
    { kind: StockMovementKind.SHIPMENT, occurredAtMs: FIRST_HISTORY_DAY, quantityBase: 2_800_000n },
    { kind: StockMovementKind.RESERVE, occurredAtMs: FIRST_HISTORY_DAY + 1, quantityBase: 4_000_000n },
    { kind: StockMovementKind.SHIPMENT, occurredAtMs: TODAY_START, quantityBase: 2_000_000n },
  ]);
  expect((await readGalaRows(fixture))[0]).toMatchObject({
    dailyForecastQuantityBase: 100_000n,
    forecastSource: ExpiryPromotionForecastSource.STOCK_SHIPMENTS,
    observedDays: 28,
    sellThroughDays: 5n,
    state: ExpiryPromotionState.OFFER_READY,
  });

  await addHistory(fixture.runtime, [{ kind: StockMovementKind.SHIPMENT, occurredAtMs: TODAY_START - 1, quantityBase: 560_000n }]);
  expect(await readGalaRows(fixture)).toEqual([]);
});

it('retains the rule on a saved world with actual history and distinguishes incomplete, zero and nonzero dispatch', async () => {
  const fixture = await createExpiryPromotionFixture(await createSeedSnapshotWithTopology(undefined));
  await addHistory(fixture.runtime, [
    { kind: StockMovementKind.OPENING_BALANCE, occurredAtMs: FIRST_HISTORY_DAY + 60_000, quantityBase: 4_000_000n },
  ]);
  expect((await readGalaRows(fixture))[0]).toMatchObject({
    forecastSource: ExpiryPromotionForecastSource.STOCK_SHIPMENTS,
    observedDays: 27,
    state: ExpiryPromotionState.INSUFFICIENT_HISTORY,
  });
  await addHistory(fixture.runtime, [
    { kind: StockMovementKind.OPENING_BALANCE, occurredAtMs: FIRST_HISTORY_DAY, quantityBase: 4_000_000n },
  ]);
  expect((await readGalaRows(fixture))[0]).toMatchObject({
    dailyForecastQuantityBase: 0n,
    forecastSource: ExpiryPromotionForecastSource.STOCK_SHIPMENTS,
    observedDays: 28,
    state: ExpiryPromotionState.ZERO_DISPATCH,
  });
  await addHistory(fixture.runtime, [
    { kind: StockMovementKind.SHIPMENT, occurredAtMs: FIRST_HISTORY_DAY + 60_000, quantityBase: 28_000n },
  ]);
  expect((await readGalaRows(fixture))[0]).toMatchObject({
    dailyForecastQuantityBase: 1_000n,
    forecastSource: ExpiryPromotionForecastSource.STOCK_SHIPMENTS,
    offer: { discountBasisPoints: 2_000, quantityBase: 5_760_000n, tierPrice: { amountMinor: 8_648n } },
    state: ExpiryPromotionState.OFFER_READY,
  });
});

it('does not treat a user posting the demo document number as the origin of demo history', async () => {
  const fixture = await createExpiryPromotionFixture(await createSeedSnapshotWithTopology(undefined));
  const balance = getGalaBalances(fixture.runtime)[0];
  if (balance === undefined) {
    throw new Error('Missing stored Gala balance');
  }
  await fixture.stock.postOpeningStock({
    cellId: balance.cellId,
    idempotencyKey: 'f0000000-0000-4000-8000-000000000032',
    kind: HandlingUnitKind.PALLET,
    lines: [{
      batchNumber: BATCH_NUMBER,
      expiresOn: { day: 16, month: 10, year: 2026 },
      productId: PRODUCT_ID,
      quantityBase: 480_000n,
      status: StockStatus.AVAILABLE,
    }],
    sourceDocumentNumber: 'DEMO-EXPIRY-GALA-01',
    sscc: '000000000000000017',
    warehouseId,
  }, SUPPLIER);
  const userBatch = (await readGalaRows(fixture)).find(item => item.batchNumber === BATCH_NUMBER);
  expect(userBatch).toMatchObject({
    forecastSource: ExpiryPromotionForecastSource.UNSPECIFIED,
    observedDays: 0,
    state: ExpiryPromotionState.INSUFFICIENT_HISTORY,
  });
  expect(userBatch?.offer).toBeUndefined();
});

it('groups earlier and same-day FEFO positions, excludes unavailable lines and declines a mixed pallet', async () => {
  const fixture = await createExpiryPromotionFixture(undefined);
  const { runtime, stock } = fixture;
  const balance = getGalaBalances(runtime).find(item => item.lines[0]?.batch?.number === BATCH_NUMBER);
  if (balance === undefined) {
    throw new Error('Missing seeded Gala balance');
  }
  await stock.postOpeningStock({
    cellId: balance.cellId,
    idempotencyKey: 'f0000000-0000-4000-8000-000000000031',
    kind: HandlingUnitKind.PALLET,
    lines: [
      { batchNumber: 'EARLIER', expiresOn: { day: 14, month: 10, year: 2026 }, productId: PRODUCT_ID,
        quantityBase: 20_000n, status: StockStatus.AVAILABLE },
      { batchNumber: 'EQUAL', expiresOn: { day: 16, month: 10, year: 2026 }, productId: PRODUCT_ID,
        quantityBase: 480_000n, status: StockStatus.AVAILABLE },
      { batchNumber: 'HOLD', expiresOn: { day: 16, month: 10, year: 2026 }, productId: PRODUCT_ID,
        quantityBase: 1_000_000n, status: StockStatus.QUARANTINE },
    ],
    sourceDocumentNumber: 'TEST-FEFO',
    sscc: '000000000000000017',
    warehouseId,
  }, SUPPLIER);

  const combined = await readGalaRows(fixture);
  expect(combined).toHaveLength(2);
  expect(combined.find(item => item.batchNumber === BATCH_NUMBER)).toMatchObject({
    availableQuantityBase: 480_000n, sellThroughDays: 10n, state: ExpiryPromotionState.OFFER_READY,
  });
  expect(combined.find(item => item.batchNumber === 'EQUAL')).toMatchObject({
    availableQuantityBase: 480_000n, reason: ExpiryPromotionBlockReason.BATCH_UNAVAILABLE, sellThroughDays: 10n,
    state: ExpiryPromotionState.RISK_WITHOUT_OFFER,
  });
  const firstPage = await fixture.client.listWarehouseExpiryPromotions({ page: { pageSize: 1 }, warehouseId }, SUPPLIER);
  const nextPage = await fixture.client.listWarehouseExpiryPromotions({
    page: { pageSize: 1, pageToken: firstPage.page?.nextPageToken }, warehouseId,
  }, SUPPLIER);
  expect([...firstPage.items, ...nextPage.items]).toEqual(combined);

  await runtime.command((transaction) => {
    for (const line of balance.lines) {
      line.status = StockStatus.RESERVED;
    }
    recordStockMovement(transaction, runtime, SeedUserId.ADMIN_2, balance, {
      fromCellId: balance.cellId, kind: StockMovementKind.RESERVE, sourceDocumentNumber: 'TEST-RESERVE',
    });
  });
  expect(await readGalaRows(fixture)).toMatchObject([{
    batchNumber: 'EQUAL', reason: ExpiryPromotionBlockReason.BATCH_UNAVAILABLE, sellThroughDays: 5n,
  }]);
});

it('recalculates the current tier after a price update and suppresses an expired price list', async () => {
  const fixture = await createExpiryPromotionFixture(undefined);
  const { runtime } = fixture;
  const [before] = await readGalaRows(fixture);
  const price = runtime.read.get('listingPrices', LISTING_ID);
  const [tier, ...otherTiers] = price?.tiers ?? [];
  const tierPrice = tier?.price;
  if (price === undefined || tier === undefined || tierPrice === undefined) {
    throw new Error('Missing Gala price tier');
  }
  await runtime.command((transaction) => {
    transaction.put('listingPrices', {
      ...price, tiers: [{ ...tier, price: { ...tierPrice, amountMinor: 10_000n } }, ...otherTiers], version: price.version + 1n,
    });
  });
  const [requoted] = await readGalaRows(fixture);
  expect(requoted?.offer).toMatchObject({
    goodsTotal: { amountMinor: 3_840_000n }, proposedPrice: { amountMinor: 8_000n }, tierPrice: { amountMinor: 10_000n },
  });
  expect(requoted?.offer?.proposalToken).not.toBe(before?.offer?.proposalToken);

  await runtime.command((transaction) => {
    const priceList = transaction.get('priceLists', price.priceListId);
    if (priceList?.validUntil === undefined) {
      throw new Error('Missing current price list');
    }
    transaction.put('priceLists', { ...priceList, validUntil: { ...priceList.validUntil, day: 11, month: 10, year: 2026 } });
  });
  const [withoutPrice] = await readGalaRows(fixture);
  expect(withoutPrice).toMatchObject({
    reason: ExpiryPromotionBlockReason.PRICE_UNAVAILABLE, state: ExpiryPromotionState.RISK_WITHOUT_OFFER,
  });
  expect(withoutPrice?.offer).toBeUndefined();
});

it('keeps risk visible for a discount prohibition and a floor equal to the tier', async () => {
  const fixture = await createExpiryPromotionFixture(undefined);
  const { runtime } = fixture;
  const product = runtime.read.get('products', PRODUCT_ID);
  const minPrice = product?.minPrice;
  if (product === undefined || minPrice === undefined) {
    throw new Error('Missing Gala price floor');
  }
  await runtime.command((transaction) => {
    transaction.put('products', { ...product, isDiscountForbidden: true });
  });
  const [forbidden] = await readGalaRows(fixture);
  expect(forbidden).toMatchObject({
    reason: ExpiryPromotionBlockReason.DISCOUNT_FORBIDDEN, state: ExpiryPromotionState.RISK_WITHOUT_OFFER,
  });
  expect(forbidden?.offer).toBeUndefined();
  await runtime.command((transaction) => {
    transaction.put('products', { ...product, minPrice: { ...minPrice, amountMinor: 9_400n } });
  });
  const [priceAtFloor] = await readGalaRows(fixture);
  expect(priceAtFloor).toMatchObject({
    reason: ExpiryPromotionBlockReason.DISCOUNT_UNAVAILABLE, state: ExpiryPromotionState.RISK_WITHOUT_OFFER,
  });
  expect(priceAtFloor?.offer).toBeUndefined();
});

it('retains risk when the published listing minimum or step cannot be fulfilled by the available batch', async () => {
  const fixture = await createExpiryPromotionFixture(undefined);
  const { runtime } = fixture;
  const listing = runtime.read.get('listings', LISTING_ID);
  if (listing === undefined) {
    throw new Error('Missing Gala listing');
  }
  await runtime.command((transaction) => {
    transaction.put('listings', { ...listing, minOrderQuantity: 960_000n, orderStep: 960_000n });
  });
  const [wrongQuantity] = await readGalaRows(fixture);
  expect(wrongQuantity).toMatchObject({
    availableQuantityBase: 480_000n, reason: ExpiryPromotionBlockReason.BATCH_UNAVAILABLE, state: ExpiryPromotionState.RISK_WITHOUT_OFFER,
  });
  expect(wrongQuantity?.offer).toBeUndefined();

  await runtime.command((transaction) => {
    transaction.put('listings', { ...listing, isPublished: false });
  });
  const [unpublished] = await readGalaRows(fixture);
  expect(unpublished).toMatchObject({
    reason: ExpiryPromotionBlockReason.PRICE_UNAVAILABLE, state: ExpiryPromotionState.RISK_WITHOUT_OFFER,
  });
  expect(unpublished?.offer).toBeUndefined();
});

it('checks the verified supplier and both warehouse permissions before exposing or paginating rows', async () => {
  const harness = createModuleHarness();
  const client = createClient(WarehouseExpiryPromotionService, harness.transport);
  const warehouseOnly = await addTestMember(harness, { organizationId: tenantId, permissions: ['promotion_view', 'warehouse_view'],
    warehouseIds: [] });
  const inventoryOnly = await addTestMember(harness, { organizationId: tenantId, permissions: ['promotion_view', 'inventory_view'],
    warehouseIds: [] });
  const organizationOnly = await addTestMember(harness, { organizationId: tenantId, permissions: ['promotion_view'], warehouseIds: [] });
  const otherWarehouse = SeedWarehouseId.SUPPLIER_1_WAREHOUSE_1;
  await harness.runtime.command((transaction) => {
    const member = transaction.listBy('memberships', 'userId', organizationOnly)[0];
    if (member === undefined) {
      throw new Error('Missing membership for the scoped viewer');
    }
    const roleId = harness.random.uuid();
    transaction.put('roles', create(RoleSchema, { id: roleId, name: 'Доступ к остаткам',
      permissions: ['warehouse_view', 'inventory_view'], tenantId }));
    transaction.put('memberships', { ...member, roleAssignments: [...member.roleAssignments,
      create(RoleAssignmentSchema, { roleId, warehouseIds: [otherWarehouse] })] });
  });
  const read = (userId: string, organizationId: string, requestedWarehouse: string): Promise<ListWarehouseExpiryPromotionsResponse> =>
    client.listWarehouseExpiryPromotions({ warehouseId: requestedWarehouse }, callAs(userId, organizationId));
  const purchaser = await captureError(read(SeedUserId.ADMIN_1, SeedOrganizationId.CUSTOMER_1, SeedWarehouseId.CUSTOMER_1_WAREHOUSE_1));
  const noInventory = await captureError(read(warehouseOnly, tenantId, warehouseId));
  const noWarehouse = await captureError(read(inventoryOnly, tenantId, warehouseId));
  const wrongScope = await captureError(read(organizationOnly, tenantId, warehouseId));
  const foreign = await captureError(read(SeedUserId.ADMIN_2, tenantId, SeedWarehouseId.CUSTOMER_1_WAREHOUSE_1));
  expect(readErrorDetail(purchaser)).toMatchObject({ code: ErrorCode.PERMISSION_DENIED,
    params: { value: { permission: 'promotion_view' } } });
  expect(readErrorDetail(noInventory)).toMatchObject({ code: ErrorCode.PERMISSION_DENIED,
    params: { value: { permission: 'inventory_view', warehouseId } } });
  expect(readErrorDetail(noWarehouse)).toMatchObject({ code: ErrorCode.PERMISSION_DENIED,
    params: { value: { permission: 'warehouse_view', warehouseId } } });
  expect(readErrorDetail(wrongScope).code).toBe(ErrorCode.PERMISSION_DENIED);
  expect(readErrorDetail(foreign).code).toBe(ErrorCode.NOT_FOUND);
  expect((await read(organizationOnly, tenantId, otherWarehouse)).items).toEqual([]);
});
