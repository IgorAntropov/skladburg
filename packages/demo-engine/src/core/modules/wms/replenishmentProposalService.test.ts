import type { Client } from '@connectrpc/connect';
import type { Listing } from '@skladburg/contracts/catalog/v1/catalog';
import type { ReplenishmentPolicySettings } from '@skladburg/contracts/wms/v1/replenishment_policy';

import {
  create,
  fromBinary,
  toBinary,
} from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import { createClient } from '@connectrpc/connect';
import {
  AvailabilityStatus,
  BaseUnit,
  ProductSchema,
  WarehouseAvailabilitySchema,
} from '@skladburg/contracts/catalog/v1/catalog';
import { DeliveryMethod } from '@skladburg/contracts/catalog/v1/showcase';
import { CalendarDateSchema } from '@skladburg/contracts/common/v1/date';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import { ErrorCode } from '@skladburg/contracts/common/v1/error';
import {
  DealSchema,
  DealService,
  DealStatus,
} from '@skladburg/contracts/deal/v1/deal';
import {
  TripRecordSchema,
  TripStatus,
} from '@skladburg/contracts/logistics/v1/trip_records';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import {
  organizationChannel,
  SUPPORT_SESSION_HEADER,
} from '@skladburg/contracts/runtime';
import {
  SupportAccessSection,
  SupportAccessStatus,
} from '@skladburg/contracts/support/v1/support_access';
import { ReceivingTaskSchema } from '@skladburg/contracts/wms/v1/receiving';
import { ReplenishmentPolicyService } from '@skladburg/contracts/wms/v1/replenishment_policy';
import {
  ReplenishmentProposalService,
  ReplenishmentProposalState,
  ReplenishmentProposalWarning,
  ReplenishmentRankingReason,
  ReplenishmentSupplierSource,
} from '@skladburg/contracts/wms/v1/replenishment_proposal';
import { StockBalanceSchema } from '@skladburg/contracts/wms/v1/stock';
import {
  expect,
  it,
} from 'vitest';

import type {
  CreateEngineOptionsValue,
  IDemoEngine,
} from '../../engine/engineTypes';
import type {
  FakeRealTimeValue,
  SpyStorageValue,
} from '../../engine/testing/engineHarness';
import type { IStateTransaction } from '../../state/index';

import { createEngine } from '../../engine/createEngine';
import {
  createEngineTransport,
  createFakeRealTime,
  createSpyStorage,
} from '../../engine/testing/engineHarness';
import {
  SeedCityId,
  SeedOrganizationId,
  SeedUserId,
  SeedWarehouseId,
} from '../../seed/seedIds';
import { WAREHOUSE_STOCK_FORECAST_DEMO } from '../../seed/warehouseStockForecastDemo';
import { createEngineState } from '../../state/index';
import { createTestSupportAccessSession } from '../../state/testRecords';
import { findPriceList } from '../catalog/catalogRecords';
import { nextUuid } from '../catalog/testing/catalogFixtures';
import { rub } from '../deals/dealRules';
import { setTestProfileRating } from '../reputation/testing/profileRatingFixture';
import {
  addTestMember,
  callAs,
  captureError,
  createModuleHarness,
  readErrorDetail,
} from '../testing/moduleHarness';

const { productId, supplierProductId, tenantId, warehouseId } = WAREHOUSE_STOCK_FORECAST_DEMO;
const KEY = { productId, warehouseId };
const DIRECTOR = callAs(SeedUserId.ADMIN_1, tenantId);
const BUYER = callAs(SeedUserId.BUYER_1, tenantId);
const SETTINGS = { safetyStockDays: 1, targetStockDays: 6 };
const FULL_PRICE_MINOR = 5_796_000n;
const SUPPLIER = SeedOrganizationId.SUPPLIER_1;
const SUPPLIER_CALL = callAs(SeedUserId.ADMIN_2, SUPPLIER);

interface ProposalWorldValue {
  engine: IDemoEngine;
  options: CreateEngineOptionsValue;
  realTime: FakeRealTimeValue;
  storage: SpyStorageValue;
}

const openWorld = async (): Promise<ProposalWorldValue> => {
  const realTime = createFakeRealTime();
  const storage = createSpyStorage();
  const options = { epoch: 'replenishment-proposal', isDemoWarehouseEnabled: true, realTime, storage };
  return { engine: await createEngine(options), options, realTime, storage };
};

const proposalClient = (engine: IDemoEngine, tabId?: string): Client<typeof ReplenishmentProposalService> =>
  createClient(ReplenishmentProposalService, createEngineTransport(engine, true, tabId));

const savePolicy = async (engine: IDemoEngine, version: bigint, patch: Partial<ReplenishmentPolicySettings>): Promise<void> => {
  const policy = createClient(ReplenishmentPolicyService, createEngineTransport(engine, true));
  const request = { ...KEY, expectedVersion: version, idempotencyKey: nextUuid(), settings: { ...SETTINGS, ...patch } };
  await policy.saveReplenishmentPolicy(request, DIRECTOR);
};

const changeWorld = async (world: ProposalWorldValue, change: (state: IStateTransaction) => void): Promise<IDemoEngine> => {
  const snapshot = await world.storage.load();
  if (snapshot === undefined) {
    throw new Error('Expected the seeded world');
  }
  const state = createEngineState(snapshot);
  state.transact(snapshot.meta.worldTimeMs, change, () => snapshot.meta).apply();
  await world.storage.replaceAll(state.toSnapshot(snapshot.meta));
  return createEngine(world.options);
};

const findSeedListing = (reader: IStateTransaction): Listing => {
  const listing = reader.listBy('listings', 'tenantId', SUPPLIER).find(candidate => candidate.productId === supplierProductId);
  if (listing === undefined) {
    throw new Error('Expected the Golden listing');
  }
  return listing;
};

it('quotes the seeded order at the exact budget and keeps the same token across tabs, time and reopening', async () => {
  const { engine, options, realTime, storage } = await openWorld();
  const client = proposalClient(engine, 'first');
  const otherTab = proposalClient(engine, 'second');
  const initial = await client.getReplenishmentProposal(KEY, DIRECTOR);
  expect(initial.proposal).toMatchObject({ policyVersion: 1n, state: ReplenishmentProposalState.READY });
  const preferredCarrierOrganizationId = SeedOrganizationId.CARRIER_1;
  await savePolicy(engine, 1n, { orderBudget: rub(FULL_PRICE_MINOR), preferredCarrierOrganizationId });
  const commitCount = storage.commits.length;
  const savedWorld = await storage.load();
  const observed: string[] = [];
  const subscription = engine.subscribe(organizationChannel(tenantId), new Headers(BUYER.headers), (events) => {
    observed.push(...events.map(event => event.payload.case ?? ''));
  });
  expect(subscription.kind).toBe('subscribed');
  const { proposal } = await client.getReplenishmentProposal(KEY, DIRECTOR);
  expect(proposal).toMatchObject({
    availableQuantityBase: 240_000n,
    baseUnit: BaseUnit.GRAM,
    consumedQuantityBase: 3_360_000n,
    excessQuantityBase: 0n,
    incomingQuantityBase: 0n,
    leadDays: 3,
    localDate: { day: 12, month: 10, year: 2026 },
    neededQuantityBase: 480_000n,
    observedDays: 28,
    offer: {
      minOrderQuantityBase: 480_000n,
      orderStepBase: 480_000n,
      preferredCarrierOrganizationId,
      priceUnitQuantityBase: 1_000n,
      quote: {
        deliveryPrice: rub(1_524_000n), etaDate: { day: 15, month: 10, year: 2026 }, goodsTotal: rub(4_272_000n),
        method: DeliveryMethod.SUPPLIER, quantity: 480_000n, total: rub(FULL_PRICE_MINOR),
      },
      supplierName: 'Яблоневый край',
      supplierSource: ReplenishmentSupplierSource.PRODUCT_LINK,
    },
    orderQuantityBase: 480_000n,
    policyVersion: 2n,
    positionQuantityBase: 240_000n,
    reorderPointQuantityBase: 480_000n,
    state: ReplenishmentProposalState.READY,
    targetQuantityBase: 720_000n,
    timeZone: 'Europe/Moscow',
    warnings: [ReplenishmentProposalWarning.SHORTAGE_BEFORE_ARRIVAL],
  });
  expect(proposal?.calculationToken).toMatch(/^[0-9a-f]{64}$/u);
  expect(proposal?.calculationToken).not.toBe(initial.proposal?.calculationToken);
  expect((await otherTab.getReplenishmentProposal(KEY, BUYER)).proposal).toEqual(proposal);
  realTime.advance(15_000);
  const later = (await client.getReplenishmentProposal(KEY, DIRECTOR)).proposal;
  expect(later?.asOf).not.toEqual(proposal?.asOf);
  expect(later?.calculationToken).toBe(proposal?.calculationToken);
  expect(storage.commits).toHaveLength(commitCount);
  expect(await storage.load()).toEqual(savedWorld);
  expect(observed).toEqual([]);
  const reopened = await createEngine(options);
  expect((await proposalClient(reopened).getReplenishmentProposal(KEY, BUYER)).proposal?.calculationToken).toBe(proposal?.calculationToken);

  await savePolicy(reopened, 2n, { orderBudget: rub(FULL_PRICE_MINOR + 1n) });
  const amended = (await proposalClient(reopened).getReplenishmentProposal(KEY, DIRECTOR)).proposal;
  expect(amended?.state).toBe(ReplenishmentProposalState.READY);
  expect(amended?.calculationToken).not.toBe(proposal?.calculationToken);
  await savePolicy(reopened, 3n, { orderBudget: rub(FULL_PRICE_MINOR - 1n) });
  const blocked = (await proposalClient(reopened).getReplenishmentProposal(KEY, DIRECTOR)).proposal;
  expect(blocked).toMatchObject({ calculationToken: '', offer: { quote: { total: rub(FULL_PRICE_MINOR) } }, policyVersion: 4n,
    state: ReplenishmentProposalState.BUDGET_EXCEEDED });
});

it('explains minimum and step separately and detects an expired current price list', async () => {
  const world = await openWorld();
  await savePolicy(world.engine, 1n, { targetStockDays: 5 });
  const client = proposalClient(world.engine);
  const minimum = (await client.getReplenishmentProposal(KEY, DIRECTOR)).proposal;
  expect(minimum).toMatchObject({ excessQuantityBase: 120_000n, neededQuantityBase: 360_000n, orderQuantityBase: 480_000n,
    warnings: [ReplenishmentProposalWarning.SHORTAGE_BEFORE_ARRIVAL, ReplenishmentProposalWarning.MINIMUM_ORDER] });
  await savePolicy(world.engine, 2n, { targetStockDays: 7 });
  const step = (await client.getReplenishmentProposal(KEY, DIRECTOR)).proposal;
  expect(step).toMatchObject({ excessQuantityBase: 360_000n, neededQuantityBase: 600_000n, orderQuantityBase: 960_000n,
    warnings: [ReplenishmentProposalWarning.SHORTAGE_BEFORE_ARRIVAL, ReplenishmentProposalWarning.ORDER_STEP] });
  const expired = await changeWorld(world, (state) => {
    const priceList = findPriceList(state, SUPPLIER);
    if (priceList === undefined) {
      throw new Error('Expected the current supplier price list');
    }
    state.put('priceLists', { ...priceList, validUntil: create(CalendarDateSchema, { day: 11, month: 10, year: 2026 }) });
  });
  expect((await proposalClient(expired).getReplenishmentProposal(KEY, DIRECTOR)).proposal).toMatchObject({
    calculationToken: '', state: ReplenishmentProposalState.QUOTE_UNAVAILABLE,
  });
});

it('stops including the same-day manifest at its confirmed ETA and updates the refresh boundary', async () => {
  const world = await openWorld();
  await savePolicy(world.engine, 1n, {});
  const delayMs = 60_000;
  const engine = await changeWorld(world, (state) => {
    const dealId = nextUuid();
    const lineId = nextUuid();
    const quantityBase = 300_000n;
    state.put('deals', create(DealSchema, {
      customerOrganizationId: tenantId,
      deadlines: { arrivalDueAt: timestampFromMs(state.worldTimeMs + delayMs) },
      deliveryMethod: DeliveryMethod.SUPPLIER,
      id: dealId,
      lines: [{ id: lineId, productSnapshot: { baseUnit: BaseUnit.GRAM }, quantity: quantityBase }],
      shipToWarehouseId: warehouseId,
      status: DealStatus.SHIPPED,
      supplierOrganizationId: SUPPLIER,
    }));
    const task = create(ReceivingTaskSchema, {
      dealId,
      expectedUnits: [{ batches: [{ dealLineId: lineId, expiresOn: { day: 18, month: 10, year: 2026 }, quantityBase }] }],
      id: dealId,
      orderLines: [{ baseUnit: BaseUnit.GRAM, dealLineId: lineId, productId, quantityBase }],
      receivingAreaId: nextUuid(),
      warehouseId,
    });
    state.put('warehouseInbound', { bytes: toBinary(ReceivingTaskSchema, task), id: task.id, lookupKey: tenantId, scopeId: warehouseId });
  });
  const client = proposalClient(engine);
  const before = (await client.getReplenishmentProposal(KEY, BUYER)).proposal;
  expect(before).toMatchObject({ calculationToken: '', incomingQuantityBase: 300_000n, positionQuantityBase: 540_000n,
    state: ReplenishmentProposalState.STOCK_SUFFICIENT });
  expect(before?.nextRefreshAt).toBeDefined();
  world.realTime.advance(delayMs);
  const overdue = (await client.getReplenishmentProposal(KEY, BUYER)).proposal;
  expect(overdue).toMatchObject({ incomingQuantityBase: 0n, orderQuantityBase: 480_000n, state: ReplenishmentProposalState.READY });
  expect(overdue?.nextRefreshAt).toBeUndefined();
  expect(overdue?.calculationToken).toMatch(/^[0-9a-f]{64}$/u);
});

it('does not combine two shipping warehouses in the same city and withholds exchange terms without a fresh rate', async () => {
  const world = await openWorld();
  await savePolicy(world.engine, 1n, {});
  const withoutDelivery = await changeWorld(world, (state) => {
    const terms = state.get('salesTerms', SUPPLIER);
    if (terms === undefined) {
      throw new Error('Expected the supplier sales terms');
    }
    state.put('salesTerms', { ...terms, ownDelivery: undefined });
  });
  const exchange = (await proposalClient(withoutDelivery).getReplenishmentProposal(KEY, DIRECTOR)).proposal;
  expect(exchange).toMatchObject({ calculationToken: '', offer: { supplierOrganizationId: SUPPLIER },
    state: ReplenishmentProposalState.DELIVERY_QUOTE_REQUIRED });
  expect(exchange?.leadDays).toBeUndefined();
  expect(exchange?.offer?.quote).toBeUndefined();

  const split = await changeWorld(world, (state) => {
    const original = state.get('salesTerms', SUPPLIER);
    const sourceId = SeedWarehouseId.SUPPLIER_1_WAREHOUSE_1;
    const source = state.get('warehouses', sourceId);
    if (source === undefined || original === undefined) {
      throw new Error('Expected the supplier warehouse and terms');
    }
    const anotherId = nextUuid();
    state.put('warehouses', { ...source, id: anotherId });
    const listing = findSeedListing(state);
    state.put('listings', { ...listing, availability: [sourceId, anotherId].map(id => create(WarehouseAvailabilitySchema, {
      quantity: 300_000n, status: AvailabilityStatus.IN_STOCK, warehouseId: id,
    })) });
    state.put('salesTerms', { ...original, ownDelivery: { $typeName: 'catalog.v1.OwnDeliveryTerms', minimumCharge: rub(100_000n),
      pricePerKm: rub(1_000n) } });
  });
  expect((await proposalClient(split).getReplenishmentProposal(KEY, DIRECTOR)).proposal).toMatchObject({
    calculationToken: '', orderQuantityBase: 480_000n, state: ReplenishmentProposalState.INSUFFICIENT_SUPPLY,
  });
});

it.each([
  { expiresOn: 18, isFulfillable: true, quantityBase: 480_000n },
  { expiresOn: 18, isFulfillable: false, quantityBase: 600_000n },
  { expiresOn: 14, isFulfillable: false, quantityBase: 480_000n },
])('matches deal confirmation for a whole unit of $quantityBase g expiring on October $expiresOn', async (testCase) => {
  const world = await openWorld();
  await savePolicy(world.engine, 1n, {});
  const shipFromWarehouseId = SeedWarehouseId.SUPPLIER_1_WAREHOUSE_2;
  const expectedQuantity = 480_000n;
  const desiredDate = { day: 15, month: 10, year: 2026 };
  let listingId = '';
  const engine = await changeWorld(world, (state) => {
    const listing = findSeedListing(state);
    listingId = listing.id;
    state.put('listings', { ...listing, availability: listing.availability.filter(entry => entry.warehouseId === shipFromWarehouseId) });
    const sourceUnits = state.listBy('stockBalances', 'scopeId', shipFromWarehouseId).flatMap((record) => {
      const balance = fromBinary(StockBalanceSchema, record.bytes);
      return balance.lines.some(line => line.batch?.productId === listing.productId) ? [{ balance, record }] : [];
    });
    const retained = sourceUnits[0];
    const line = retained?.balance.lines[0];
    if (retained === undefined || line?.batch === undefined) {
      throw new Error('Expected seeded Golden stock at the outbound WMS warehouse');
    }
    for (const { record } of sourceUnits.slice(1)) {
      state.delete('stockBalances', record.id);
    }
    const batch = { ...line.batch, expiresOn: create(CalendarDateSchema, { ...desiredDate, day: testCase.expiresOn }) };
    const stock = { ...retained.balance, lines: [{ ...line, batch, quantityBase: testCase.quantityBase }] };
    state.put('stockBalances', { ...retained.record, bytes: toBinary(StockBalanceSchema, stock) });
  });

  const commitsBeforeRead = world.storage.commits.length;
  const proposal = (await proposalClient(engine).getReplenishmentProposal(KEY, DIRECTOR)).proposal;
  expect(world.storage.commits).toHaveLength(commitsBeforeRead);
  expect(proposal?.orderQuantityBase).toBe(expectedQuantity);
  if (testCase.isFulfillable) {
    expect(proposal).toMatchObject({ offer: { quote: { etaDate: desiredDate, total: rub(FULL_PRICE_MINOR) } },
      state: ReplenishmentProposalState.READY });
  }
  else {
    expect(proposal).toMatchObject({ calculationToken: '', state: ReplenishmentProposalState.INSUFFICIENT_SUPPLY });
    expect(proposal?.offer?.quote).toBeUndefined();
  }

  const deals = createClient(DealService, createEngineTransport(engine, true));
  const dealId = nextUuid();
  const draft = await deals.createDealDraft({
    dealId,
    desiredDate,
    expectedVersion: 0,
    idempotencyKey: nextUuid(),
    lines: [{ listingId, quantity: expectedQuantity }],
    shipFromCityId: SeedCityId.KRASNODAR,
    shipToWarehouseId: warehouseId,
    supplierOrganizationId: SUPPLIER,
  }, DIRECTOR);
  expect(draft.deal).toMatchObject({ deliveryTotal: rub(1_524_000n), goodsTotal: rub(4_272_000n) });
  const submitted = await deals.submitDeal({ dealId, expectedVersion: 1, goodsTotal: draft.deal?.goodsTotal,
    idempotencyKey: nextUuid() }, DIRECTOR);
  const confirmation = deals.confirmDeal({ dealId, expectedVersion: 2, goodsTotal: submitted.deal?.goodsTotal,
    idempotencyKey: nextUuid(), shipFromWarehouseId }, SUPPLIER_CALL);
  if (testCase.isFulfillable) {
    expect((await confirmation).deal?.status).toBe(DealStatus.AGREED);
    expect((await world.storage.load())?.collections.warehouseOutbound.has(dealId)).toBe(true);
  }
  else {
    expect(readErrorDetail(await captureError(confirmation))).toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
      params: { case: 'validationFailed', value: { violations: [
        { fieldPath: 'lines[0].quantity', ruleId: 'deal.quantity.unavailable' },
      ] } },
    });
    expect((await world.storage.load())?.collections.warehouseOutbound.has(dealId)).toBe(false);
  }
});

it('ranks linked suppliers and uses exact closed history or an eligible explicit preference first', async () => {
  const world = await openWorld();
  await savePolicy(world.engine, 1n, { autoApprovalLimit: rub(7_000_000n) });
  const alternateSupplierId = SeedOrganizationId.SUPPLIER_2;
  const historicalDealId = nextUuid();
  const alternateListingId = nextUuid();
  const alternate = await changeWorld(world, (state) => {
    const source = findSeedListing(state);
    const product = state.get('products', source.productId);
    const price = state.get('listingPrices', source.id);
    const priceList = findPriceList(state, alternateSupplierId);
    const terms = state.get('salesTerms', SUPPLIER);
    if (product === undefined || price === undefined || priceList === undefined || terms?.ownDelivery === undefined) {
      throw new Error('Expected the seed catalog');
    }
    const newProductId = nextUuid();
    state.put('products', { ...product, id: newProductId, tenantId: alternateSupplierId });
    state.put('productLinks', {
      customerOrganizationId: tenantId, customerProductId: productId, id: nextUuid(), isCreatedFromDeal: false,
      supplierOrganizationId: alternateSupplierId, supplierProductId: newProductId,
    });
    state.put('listings', {
      ...source, availability: [create(WarehouseAvailabilitySchema, {
        quantity: 10_000_000n, status: AvailabilityStatus.IN_STOCK, warehouseId: SeedWarehouseId.SUPPLIER_2_WAREHOUSE_1,
      })], id: alternateListingId, productId: newProductId, tenantId: alternateSupplierId,
    });
    state.put('listingPrices', { ...price, listingId: alternateListingId, priceListId: priceList.id, tenantId: alternateSupplierId });
    state.put('salesTerms', {
      ...terms, organizationId: alternateSupplierId,
      ownDelivery: { ...terms.ownDelivery, minimumCharge: rub(2_000_000n), pricePerKm: rub(0n) },
    });
    setTestProfileRating(state, alternateSupplierId, ProfileKind.SUPPLIER, 10_000);
  });
  const originalProposal = (await proposalClient(alternate).getReplenishmentProposal(KEY, DIRECTOR)).proposal;
  expect(originalProposal).toMatchObject({
    offer: {
      quote: { total: rub(FULL_PRICE_MINOR) }, rankingReason: ReplenishmentRankingReason.LOWEST_TOTAL,
      supplierOrganizationId: SUPPLIER, supplierSource: ReplenishmentSupplierSource.RANKED,
    },
    state: ReplenishmentProposalState.READY,
  });
  const policy = createClient(ReplenishmentPolicyService, createEngineTransport(alternate, true));
  await policy.setReplenishmentAutoApproval({ ...KEY, expectedVersion: 2n, idempotencyKey: nextUuid(), isEnabled: true }, DIRECTOR);
  const previousDealCount = (await world.storage.load())?.collections.deals.size;
  for (let step = 0; step < 4; step += 1) {
    world.realTime.advance(15_000);
    await alternate.tick();
  }
  expect((await world.storage.load())?.collections.deals.size).toBe(previousDealCount);
  const manualProposal = (await proposalClient(alternate).getReplenishmentProposal(KEY, DIRECTOR)).proposal;
  expect(manualProposal?.state).toBe(ReplenishmentProposalState.READY);
  const equalTotal = await changeWorld(world, (state) => {
    const terms = state.get('salesTerms', SUPPLIER);
    if (terms?.ownDelivery === undefined) {
      throw new Error('Expected supplier delivery terms');
    }
    state.put('salesTerms', {
      ...terms, organizationId: alternateSupplierId,
      ownDelivery: { ...terms.ownDelivery, minimumCharge: rub(1_524_000n), pricePerKm: rub(0n) },
    });
  });
  expect((await proposalClient(equalTotal).getReplenishmentProposal(KEY, DIRECTOR)).proposal?.offer).toMatchObject({
    quote: { total: rub(FULL_PRICE_MINOR) }, rankingReason: ReplenishmentRankingReason.RATING,
    supplierOrganizationId: alternateSupplierId,
  });
  const staleApproval = proposalClient(equalTotal).approveReplenishmentProposal({
    ...KEY, calculationToken: manualProposal?.calculationToken ?? '', expectedTotal: rub(FULL_PRICE_MINOR), idempotencyKey: nextUuid(),
  }, DIRECTOR);
  expect(readErrorDetail(await captureError(staleApproval)).params).toMatchObject({
    case: 'validationFailed', value: { violations: [{ fieldPath: 'calculation_token', ruleId: 'replenishment.terms_changed' }] },
  });
  await savePolicy(equalTotal, 3n, { orderBudget: rub(FULL_PRICE_MINOR - 1n) });
  expect((await proposalClient(equalTotal).getReplenishmentProposal(KEY, DIRECTOR)).proposal).toMatchObject({
    calculationToken: '', state: ReplenishmentProposalState.BUDGET_EXCEEDED,
  });
  await savePolicy(equalTotal, 4n, {});
  const historical = await changeWorld(world, (state) => {
    const id = historicalDealId;
    const source = state.get('warehouses', SeedWarehouseId.SUPPLIER_2_WAREHOUSE_1);
    if (source === undefined) {
      throw new Error('Expected the second supplier warehouse');
    }
    state.put('deals', create(DealSchema, {
      customerOrganizationId: tenantId,
      id,
      lines: [{ id: nextUuid(), listingId: alternateListingId, productSnapshot: { baseUnit: BaseUnit.GRAM }, quantity: 480_000n }],
      shipFromCityId: source.cityId,
      shipToWarehouseId: warehouseId,
      status: DealStatus.CLOSED,
      supplierOrganizationId: alternateSupplierId,
      updatedAt: timestampFromMs(state.worldTimeMs - 60_000),
    }));
    state.put('trips', create(TripRecordSchema, {
      customerOrganizationId: tenantId,
      dealId: id,
      id: nextUuid(),
      status: TripStatus.CLOSED,
      supplierOrganizationId: alternateSupplierId,
      transportOrder: {
        carrierOrganizationId: SeedOrganizationId.CARRIER_1,
        delivery: { organizationId: tenantId, warehouseId },
        pickup: { cityId: source.cityId, organizationId: alternateSupplierId },
      },
    }));
  });
  expect((await proposalClient(historical).getReplenishmentProposal(KEY, DIRECTOR)).proposal?.offer).toMatchObject({
    preferredCarrierOrganizationId: SeedOrganizationId.CARRIER_1,
    supplierOrganizationId: alternateSupplierId, supplierSource: ReplenishmentSupplierSource.LAST_SUCCESSFUL_DEAL,
  });
  await savePolicy(historical, 5n, { preferredSupplierOrganizationId: SUPPLIER });
  expect((await proposalClient(historical).getReplenishmentProposal(KEY, DIRECTOR)).proposal?.offer).toMatchObject({
    preferredCarrierOrganizationId: '',
    supplierOrganizationId: SUPPLIER, supplierSource: ReplenishmentSupplierSource.PREFERRED,
  });
  const fallback = await changeWorld(world, (state) => {
    state.put('listings', { ...findSeedListing(state), isPublished: false });
  });
  expect((await proposalClient(fallback).getReplenishmentProposal(KEY, DIRECTOR)).proposal?.offer).toMatchObject({
    supplierOrganizationId: alternateSupplierId, supplierSource: ReplenishmentSupplierSource.LAST_SUCCESSFUL_DEAL,
  });
  await savePolicy(fallback, 6n, {});
  const bothBlocked = await changeWorld(world, (state) => {
    state.delete('deals', historicalDealId);
    const original = findSeedListing(state);
    const second = state.get('listings', alternateListingId);
    if (second === undefined) {
      throw new Error('Expected the alternate listing');
    }
    for (const [listing, sourceId] of [
      [original, SeedWarehouseId.SUPPLIER_1_WAREHOUSE_1], [second, SeedWarehouseId.SUPPLIER_2_WAREHOUSE_1],
    ] as const) {
      state.put('listings', { ...listing, availability: [create(WarehouseAvailabilitySchema, {
        quantity: 300_000n, status: AvailabilityStatus.IN_STOCK, warehouseId: sourceId,
      })], isPublished: true });
    }
  });
  const blocked = (await proposalClient(bothBlocked).getReplenishmentProposal(KEY, DIRECTOR)).proposal;
  expect(blocked?.state).toBe(ReplenishmentProposalState.INSUFFICIENT_SUPPLY);
  expect(blocked?.offer).toBeUndefined();
});

it('requires both organization grants and both warehouse grants before reading the owned pair', async () => {
  const harness = createModuleHarness();
  const client = createClient(ReplenishmentProposalService, harness.transport);
  await harness.runtime.command((state) => {
    state.put('products', create(ProductSchema, { id: productId, tenantId }));
  });
  const allPermissions = ['auto_order_view', 'warehouse_view', 'marketplace_view', 'inventory_view'];
  for (const missing of allPermissions) {
    const userId = await addTestMember(harness, {
      organizationId: tenantId, permissions: allPermissions.filter(permission => permission !== missing), warehouseIds: [],
    });
    const error = await captureError(client.getReplenishmentProposal(KEY, callAs(userId, tenantId)));
    expect(readErrorDetail(error)).toMatchObject({ code: ErrorCode.PERMISSION_DENIED,
      params: { case: 'permissionDenied', value: { permission: missing } } });
  }
  for (const [request, entity] of [
    [{ ...KEY, productId: supplierProductId }, EntityKind.PRODUCT],
    [{ ...KEY, warehouseId: SeedWarehouseId.SUPPLIER_1_WAREHOUSE_1 }, EntityKind.WAREHOUSE],
  ] as const) {
    const error = await captureError(client.getReplenishmentProposal(request, DIRECTOR));
    expect(readErrorDetail(error)).toMatchObject({ code: ErrorCode.NOT_FOUND, params: { case: 'notFound', value: { entity } } });
  }
  const restrictedId = await addTestMember(harness, {
    organizationId: tenantId, permissions: ['warehouse_view', 'inventory_view'], warehouseIds: [SeedWarehouseId.CUSTOMER_1_WAREHOUSE_2],
  });
  const wideId = await addTestMember(harness, {
    organizationId: tenantId, permissions: ['auto_order_view', 'marketplace_view'], warehouseIds: [],
  });
  const member = harness.runtime.read.listBy('memberships', 'userId', wideId)[0];
  const scoped = harness.runtime.read.listBy('memberships', 'userId', restrictedId)[0];
  if (member === undefined || scoped === undefined) {
    throw new Error('Expected membership fixtures');
  }
  await harness.runtime.command((state) => {
    state.put('memberships', { ...member, roleAssignments: [...member.roleAssignments, ...scoped.roleAssignments] });
  });
  const caller = callAs(wideId, tenantId);
  const denied = await captureError(client.getReplenishmentProposal(KEY, caller));
  expect(readErrorDetail(denied)).toMatchObject({ code: ErrorCode.PERMISSION_DENIED,
    params: { case: 'permissionDenied', value: { permission: 'inventory_view', warehouseId } } });
  expect((await client.getReplenishmentProposal({ ...KEY, warehouseId: SeedWarehouseId.CUSTOMER_1_WAREHOUSE_2 }, caller)).proposal?.state)
    .toBe(ReplenishmentProposalState.NO_POLICY);
  const staff = SeedUserId.OPERATOR_SUPER_ADMIN_1;
  const session = createTestSupportAccessSession(nextUuid(), tenantId, staff, SupportAccessStatus.ACTIVE, {
    expiresAt: timestampFromMs(harness.runtime.getWorldTimeMs() + 60_000), section: SupportAccessSection.DEALS,
  });
  await harness.runtime.command((state) => {
    state.put('supportAccessSessions', session);
  });
  const headers = new Headers(callAs(staff, tenantId).headers);
  headers.set(SUPPORT_SESSION_HEADER, session.id);
  const support = await captureError(client.getReplenishmentProposal(KEY, { headers }));
  expect(readErrorDetail(support).code).toBe(ErrorCode.PERMISSION_DENIED);
});
