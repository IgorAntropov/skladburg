import type { MessageInitShape } from '@bufbuild/protobuf';
import type { Deal } from '@skladburg/contracts/deal/v1/deal';
import type { ReceivingTask } from '@skladburg/contracts/wms/v1/receiving';

import {
  create,
  toBinary,
} from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import {
  BaseUnit,
  ProductSchema,
} from '@skladburg/contracts/catalog/v1/catalog';
import { DeliveryMethod } from '@skladburg/contracts/catalog/v1/showcase';
import {
  DealSchema,
  DealStatus,
} from '@skladburg/contracts/deal/v1/deal';
import { TripRecordSchema } from '@skladburg/contracts/logistics/v1/trip_records';
import { WarehouseSchema } from '@skladburg/contracts/organization/v1/organization';
import {
  ReceivingTaskSchema,
  ReceivingTaskStatus,
} from '@skladburg/contracts/wms/v1/receiving';
import {
  expect,
  it,
} from 'vitest';

import type { IEngineState } from '../../state/index';

import { createDomainErrors } from '../../errors/index';
import { createSeededRandom } from '../../ports/index';
import {
  createEmptySnapshot,
  createEngineState,
  TABLE_DEFINITIONS,
} from '../../state/index';
import { readReplenishmentInbound } from './replenishmentInbound';

const WAREHOUSE = create(WarehouseSchema, { id: 'warehouse', tenantId: 'owner', timeZone: 'Europe/Moscow' });
const PRODUCT = create(ProductSchema, { baseUnit: BaseUnit.GRAM, id: 'apples', shelfLifeDays: 30, tenantId: WAREHOUSE.tenantId });
const NOW_MS = Date.UTC(2026, 9, 12, 20, 30);
const SAME_DAY_MS = Date.UTC(2026, 9, 12, 20, 59);
const NEXT_DAY_MS = Date.UTC(2026, 9, 12, 21);

interface InboundFixtureValue {
  deal: Deal;
  manifest?: ReceivingTask | undefined;
  manifestTenantId?: string | undefined;
  trip?: Omit<MessageInitShape<typeof TripRecordSchema>, '$typeName'> | undefined;
}

const createDeal = (
  id: string, fields: Omit<MessageInitShape<typeof DealSchema>, '$typeName'> = {},
): Deal => create(DealSchema, {
  customerOrganizationId: WAREHOUSE.tenantId,
  deadlines: { arrivalDueAt: timestampFromMs(NEXT_DAY_MS) },
  deliveryMethod: DeliveryMethod.SUPPLIER,
  id,
  lines: [
    { id: 'apples-line', productSnapshot: { baseUnit: BaseUnit.GRAM }, quantity: 100n },
    { id: 'other-line', productSnapshot: { baseUnit: BaseUnit.GRAM }, quantity: 200n },
  ],
  shipToWarehouseId: WAREHOUSE.id,
  status: DealStatus.SHIPPED,
  supplierOrganizationId: 'supplier',
  ...fields,
});

const createManifest = (
  deal: Deal, fields: Omit<MessageInitShape<typeof ReceivingTaskSchema>, '$typeName'> = {},
): ReceivingTask => create(ReceivingTaskSchema, {
  dealId: deal.id,
  expectedUnits: [{
    batches: [{ dealLineId: 'apples-line', expiresOn: { day: 13, month: 10, year: 2026 }, quantityBase: 100n }],
    id: 'unit',
  }],
  id: deal.id,
  orderLines: [
    { baseUnit: PRODUCT.baseUnit, dealLineId: 'apples-line', productId: PRODUCT.id, quantityBase: 200n },
    { baseUnit: PRODUCT.baseUnit, dealLineId: 'other-line', productId: 'pears', quantityBase: 200n },
  ],
  receivingAreaId: 'dock',
  warehouseId: WAREHOUSE.id,
  ...fields,
});

const fixtureState = (fixtures: readonly InboundFixtureValue[]): IEngineState => {
  const snapshot = createEmptySnapshot();
  const deals = new Map(snapshot.collections.deals);
  const warehouseInbound = new Map(snapshot.collections.warehouseInbound);
  const trips = new Map(snapshot.collections.trips);
  for (const { deal, manifest, manifestTenantId, trip: tripInit } of fixtures) {
    deals.set(deal.id, TABLE_DEFINITIONS.deals.encode(deal));
    if (manifest !== undefined) {
      warehouseInbound.set(deal.id, TABLE_DEFINITIONS.warehouseInbound.encode({
        bytes: toBinary(ReceivingTaskSchema, manifest),
        id: deal.id,
        lookupKey: manifestTenantId ?? WAREHOUSE.tenantId,
        scopeId: manifest.warehouseId,
      }));
    }
    if (tripInit !== undefined) {
      const trip = create(TripRecordSchema, {
        customerOrganizationId: deal.customerOrganizationId,
        dealId: deal.id,
        id: `trip-${deal.id}`,
        supplierOrganizationId: deal.supplierOrganizationId,
        transportOrder: { delivery: { organizationId: WAREHOUSE.tenantId, warehouseId: WAREHOUSE.id } },
        ...tripInit,
      });
      trips.set(trip.id, TABLE_DEFINITIONS.trips.encode(trip));
    }
  }
  return createEngineState({ ...snapshot, collections: { ...snapshot.collections, deals, trips, warehouseInbound } });
};

const readFixtures = (fixtures: readonly InboundFixtureValue[]): ReturnType<typeof readReplenishmentInbound> =>
  readReplenishmentInbound(fixtureState(fixtures).read, createDomainErrors(createSeededRandom(0)), WAREHOUSE, PRODUCT, NOW_MS);

it('uses the confirmed delivery times, local days and stable deal order, caps each order line and removes expired lots', () => {
  const direct = createDeal('z-direct', { deadlines: { arrivalDueAt: timestampFromMs(SAME_DAY_MS) } });
  const exchange = createDeal('a-exchange', {
    deadlines: { arrivalDueAt: timestampFromMs(SAME_DAY_MS) },
    deliveryMethod: DeliveryMethod.EXCHANGE,
    status: DealStatus.IN_TRANSIT,
  });
  const expiration = { day: 13, month: 10, year: 2026 };
  const exchangeManifest = createManifest(exchange, {
    expectedUnits: [
      { batches: [
        { dealLineId: 'apples-line', expiresOn: { ...expiration, day: 12 }, quantityBase: 90n },
        { dealLineId: 'apples-line', expiresOn: expiration, quantityBase: 40n },
        { dealLineId: 'other-line', expiresOn: expiration, quantityBase: 200n },
      ], id: 'first' },
      { batches: [
        { dealLineId: 'apples-line', expiresOn: expiration, quantityBase: 80n },
        { dealLineId: 'nonexistent-line', expiresOn: expiration, quantityBase: 500n },
      ], id: 'second' },
    ],
  });

  expect(readFixtures([
    { deal: direct, manifest: createManifest(direct) },
    { deal: exchange, manifest: exchangeManifest, trip: { assignment: { arrivalAt: timestampFromMs(NEXT_DAY_MS) } } },
  ])).toEqual({
    arrivals: [
      { arrivalAtMs: NEXT_DAY_MS, daysUntilArrival: 1, dealId: exchange.id, quantityBase: 100n },
      { arrivalAtMs: SAME_DAY_MS, daysUntilArrival: 0, dealId: direct.id, quantityBase: 100n },
    ],
    hasPendingReceipt: false,
  });
});

it('ignores foreign records, absent or overdue delivery times, pending offers, incompatible units and undocumented shipments', () => {
  const foreignManifest = createDeal('foreign-manifest');
  const foreignDeal = createDeal('foreign-deal', { customerOrganizationId: 'another-customer' });
  const anotherWarehouse = createDeal('another-warehouse', { shipToWarehouseId: 'another-warehouse' });
  const overdue = createDeal('overdue', { deadlines: { arrivalDueAt: timestampFromMs(NOW_MS - 1) } });
  const withoutEta = createDeal('no-eta', { deadlines: {} });
  const withoutAssignment = createDeal('no-assignment', { deliveryMethod: DeliveryMethod.EXCHANGE });
  const offer = createDeal('offer', { status: DealStatus.SUBMITTED });
  const incompatible = createDeal('incompatible');
  const undocumented = createDeal('undocumented');

  expect(readFixtures([
    { deal: foreignManifest, manifest: createManifest(foreignManifest), manifestTenantId: 'another-customer' },
    { deal: foreignDeal, manifest: createManifest(foreignDeal) },
    { deal: anotherWarehouse, manifest: createManifest(anotherWarehouse) },
    { deal: overdue, manifest: createManifest(overdue) },
    { deal: withoutEta, manifest: createManifest(withoutEta) },
    { deal: withoutAssignment, manifest: createManifest(withoutAssignment) },
    { deal: offer, manifest: createManifest(offer) },
    { deal: incompatible, manifest: createManifest(incompatible, {
      orderLines: [{ baseUnit: BaseUnit.PIECE, dealLineId: 'apples-line', productId: PRODUCT.id, quantityBase: 100n }],
    }) },
    { deal: undocumented },
  ])).toEqual({ arrivals: [], hasPendingReceipt: false });
});

it('counts expiration on the local day of arrival and excludes unverifiable batches of perishable goods', () => {
  const arrivedToday = createDeal('qualified');
  const manifest = createManifest(arrivedToday, {
    expectedUnits: [{
      batches: [
        { dealLineId: 'apples-line', expiresOn: { day: 12, month: 10, year: 2026 }, quantityBase: 60n },
        { dealLineId: 'apples-line', expiresOn: { day: 13, month: 10, year: 2026 }, quantityBase: 30n },
        { dealLineId: 'apples-line', expiresOn: { day: 32, month: 10, year: 2026 }, quantityBase: 30n },
        { dealLineId: 'apples-line', quantityBase: 50n },
      ],
      id: 'unit',
    }],
  });
  expect(readFixtures([{ deal: arrivedToday, manifest }]).arrivals).toEqual([
    { arrivalAtMs: NEXT_DAY_MS, daysUntilArrival: 1, dealId: arrivedToday.id, quantityBase: 30n },
  ]);
});

it('reports actual and partial receipt separately and stops counting it after reconciliation', () => {
  const arrived = createDeal('arrived', { status: DealStatus.ARRIVED });
  const claim = createDeal('claim', { status: DealStatus.CLAIM });
  const partlyReceived = createDeal('partly-received');
  const otherProduct = createDeal('other-product', { status: DealStatus.ACCEPTING });
  const done = { deal: claim, manifest: createManifest(claim, { status: ReceivingTaskStatus.RECONCILED }) };

  expect(readFixtures([
    done,
    { deal: otherProduct, manifest: createManifest(otherProduct, {
      orderLines: [{ baseUnit: BaseUnit.GRAM, dealLineId: 'other-line', productId: 'pears', quantityBase: 200n }],
      status: ReceivingTaskStatus.OPEN,
    }) },
  ])).toEqual({ arrivals: [], hasPendingReceipt: false });

  for (const { deal, manifest } of [
    { deal: arrived, manifest: createManifest(arrived, { status: ReceivingTaskStatus.OPEN }) },
    { deal: partlyReceived, manifest: createManifest(partlyReceived, { receivedUnits: [{ expectedUnitId: 'unit' }] }) },
  ]) {
    expect(readFixtures([{ deal, manifest }])).toEqual({ arrivals: [], hasPendingReceipt: true });
  }
});
