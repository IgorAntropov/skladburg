import 'fake-indexeddb/auto';
import {
  create,
  fromBinary,
  toBinary,
} from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import { createClient } from '@connectrpc/connect';
import { ProductSchema } from '@skladburg/contracts/catalog/v1/catalog';
import { WarehouseSensorAlertSchema } from '@skladburg/contracts/common/v1/warehouse_sensor_alert';
import { DealStatus } from '@skladburg/contracts/deal/v1/deal';
import { ReputationService } from '@skladburg/contracts/reputation/v1/reputation';
import {
  ExpiryPromotionDecision,
  WarehouseExpiryPromotionService,
} from '@skladburg/contracts/wms/v1/expiry_promotion';
import {
  ReceivingTaskSchema,
  ReceivingTaskStatus,
  YardAdmissionStatus,
  YardDispatchAction,
  YardDispatchEntrySchema,
  YardDispatchOutcome,
} from '@skladburg/contracts/wms/v1/receiving';
import {
  ReplenishmentAutoApprovalStatus,
  ReplenishmentPolicyService,
} from '@skladburg/contracts/wms/v1/replenishment_policy';
import {
  ReplenishmentApprovalMode,
  ReplenishmentProposalService,
} from '@skladburg/contracts/wms/v1/replenishment_proposal';
import { WarehouseEquipmentStatus } from '@skladburg/contracts/wms/v1/warehouse_equipment';
import { YardQueuePolicySchema } from '@skladburg/contracts/wms/v1/yard_queue_policy';
import { IDBFactory } from 'fake-indexeddb';
import { wrap } from 'idb';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import type { CreateEngineOptionsValue } from '../../core/engine/engineTypes';
import type {
  EngineChangeSetValue,
  EngineCollectionName,
  EngineSnapshotValue,
  StoredRecordValue,
} from '../../core/ports/index';
import type { IIndexedDbEngineStorage } from './indexedDbStorage';

import { createEngine } from '../../core/engine/index';
import {
  createEngineCaller,
  createEngineTransport,
  createFakeRealTime,
  createWarehouseRequest,
  TEST_ENGINE_EPOCH,
} from '../../core/engine/testing/engineHarness';
import { expectInitialRatingBackfill } from '../../core/engine/testing/ratingBackfillAssertions';
import { rub } from '../../core/modules/deals/dealRules';
import { readWarehouseEquipmentRecord } from '../../core/modules/wms/warehouseEquipmentRecords';
import { createMemoryStorage } from '../../core/ports/index';
import {
  createSeedSnapshot,
  SeedOrganizationId,
  SeedUserId,
  SeedWarehouseId,
} from '../../core/seed/index';
import { WAREHOUSE_STOCK_FORECAST_DEMO } from '../../core/seed/warehouseStockForecastDemo';
import {
  createEngineState,
  TABLE_DEFINITIONS,
} from '../../core/state/index';
import { ENGINE_SCHEMA_VERSION } from '../../core/state/schemaVersion';
import { WAREHOUSE_YARD_MORNING } from '../../protocol/demoScenario';
import {
  createIndexedDbStorage,
  INDEXED_DB_VERSION,
} from './indexedDbStorage';

const DATABASE_NAME = 'engine-test';
const WAREHOUSE_KEY = '3f2b8c1e-5a47-4d9b-8e21-7c6a90b4d153';

const openedStorages: IIndexedDbEngineStorage[] = [];

const openStorage = async (factory: IDBFactory = new IDBFactory()): Promise<IIndexedDbEngineStorage> => {
  const storage = await createIndexedDbStorage({ databaseName: DATABASE_NAME, factory });

  openedStorages.push(storage);

  return storage;
};

const createRichSnapshot = (): EngineSnapshotValue => {
  const seed = createSeedSnapshot();
  const bytes = new Uint8Array([0, 1, 2, 254, 255]);

  return {
    collections: {
      ...seed.collections,
      idempotency: new Map<string, StoredRecordValue>([
        [
          'key-1',
          {
            attempts: 3n,
            list: [1, 'two', null, true, { deep: [4n] }],
            payload: bytes,
          },
        ],
        ['key-2', bytes],
      ]),
    },
    meta: {
      ...seed.meta,
      channelSeq: { 'org:alpha': 7n, 'warehouse:beta': 9_007_199_254_740_993n },
      schedulerDueAtMs: { 'sensor-sweep': 1_234_567 },
      timeScale: 2,
      worldTimeMs: seed.meta.worldTimeMs + 5000,
    },
    schemaVersion: 7,
  };
};

const createUnclonableRecord = (): StoredRecordValue => new Proxy({}, {});

const withRecords = (
  snapshot: EngineSnapshotValue,
  name: EngineCollectionName,
  records: Iterable<readonly [string, StoredRecordValue]>,
): EngineSnapshotValue => ({
  ...snapshot,
  collections: { ...snapshot.collections, [name]: new Map(records) },
});

const openForeignConnection = (factory: IDBFactory, version: number): Promise<IDBDatabase> => new Promise((resolve, reject) => {
  const request = factory.open(DATABASE_NAME, version);

  request.addEventListener('success', () => {
    resolve(request.result);
  });
  request.addEventListener('error', () => {
    reject(request.error ?? new Error('The database did not open'));
  });
});

interface LegacyDatabaseValue {
  nodeStoreName: string;
  schemaVersion: number;
  storeNames: readonly string[];
  version: number;
}

const LEGACY_DATABASE_VERSION = 1;
const LEGACY_STORE_NAMES = [
  'organizations',
  'organizationSettings',
  'users',
  'memberships',
  'roles',
  'spheres',
  'cities',
  'boardNodes',
  'warehouses',
  'idempotency',
  'personas',
  'meta',
] as const;
const LEGACY_SCHEMA_VERSION = 3;
const PREVIOUS_DATABASE_VERSION = 2;
const PREVIOUS_SCHEMA_VERSION = 4;
const ROUTE_LEGS_DATABASE_VERSION = 3;
const ROUTE_LEGS_SCHEMA_VERSION = 5;
const NOTIFICATIONS_DATABASE_VERSION = 4;
const NOTIFICATIONS_SCHEMA_VERSION = 6;
const SUPPORT_ACCESS_DATABASE_VERSION = 5;
const SUPPORT_ACCESS_SCHEMA_VERSION = 7;
const SUPPORT_TICKETS_DATABASE_VERSION = 6;
const SUPPORT_TICKETS_SCHEMA_VERSION = 8;
const SUPPORT_AUDIT_DATABASE_VERSION = 7;
const SUPPORT_AUDIT_SCHEMA_VERSION = 9;
const REQUISITES_DATABASE_VERSION = 8;
const REQUISITES_SCHEMA_VERSION = 10;

const LEGACY_DATABASE: LegacyDatabaseValue = {
  nodeStoreName: 'boardNodes',
  schemaVersion: LEGACY_SCHEMA_VERSION,
  storeNames: LEGACY_STORE_NAMES,
  version: LEGACY_DATABASE_VERSION,
};

const PREVIOUS_DATABASE: LegacyDatabaseValue = {
  nodeStoreName: 'mapNodes',
  schemaVersion: PREVIOUS_SCHEMA_VERSION,
  storeNames: LEGACY_STORE_NAMES.map(name => (name === 'boardNodes' ? 'mapNodes' : name)),
  version: PREVIOUS_DATABASE_VERSION,
};

const ROUTE_LEGS_DATABASE: LegacyDatabaseValue = {
  nodeStoreName: 'mapNodes',
  schemaVersion: ROUTE_LEGS_SCHEMA_VERSION,
  storeNames: [...PREVIOUS_DATABASE.storeNames, 'routeLegs'],
  version: ROUTE_LEGS_DATABASE_VERSION,
};

const NOTIFICATIONS_DATABASE: LegacyDatabaseValue = {
  nodeStoreName: 'mapNodes',
  schemaVersion: NOTIFICATIONS_SCHEMA_VERSION,
  storeNames: [...ROUTE_LEGS_DATABASE.storeNames, 'notifications'],
  version: NOTIFICATIONS_DATABASE_VERSION,
};

const SUPPORT_ACCESS_DATABASE: LegacyDatabaseValue = {
  nodeStoreName: 'mapNodes',
  schemaVersion: SUPPORT_ACCESS_SCHEMA_VERSION,
  storeNames: [...NOTIFICATIONS_DATABASE.storeNames, 'supportAccessSessions'],
  version: SUPPORT_ACCESS_DATABASE_VERSION,
};

const SUPPORT_TICKETS_DATABASE: LegacyDatabaseValue = {
  nodeStoreName: 'mapNodes',
  schemaVersion: SUPPORT_TICKETS_SCHEMA_VERSION,
  storeNames: [...SUPPORT_ACCESS_DATABASE.storeNames, 'supportTickets', 'supportTicketMessages', 'supportBotQueue'],
  version: SUPPORT_TICKETS_DATABASE_VERSION,
};

const SUPPORT_AUDIT_DATABASE: LegacyDatabaseValue = {
  nodeStoreName: 'mapNodes',
  schemaVersion: SUPPORT_AUDIT_SCHEMA_VERSION,
  storeNames: [...SUPPORT_TICKETS_DATABASE.storeNames, 'supportAuditEntries'],
  version: SUPPORT_AUDIT_DATABASE_VERSION,
};

const REQUISITES_DATABASE: LegacyDatabaseValue = {
  nodeStoreName: 'mapNodes',
  schemaVersion: REQUISITES_SCHEMA_VERSION,
  storeNames: [...SUPPORT_AUDIT_DATABASE.storeNames, 'organizationRequisites'],
  version: REQUISITES_DATABASE_VERSION,
};

const CATALOG_DATABASE: LegacyDatabaseValue = {
  nodeStoreName: 'mapNodes',
  schemaVersion: 11,
  storeNames: [...REQUISITES_DATABASE.storeNames, 'products', 'listings', 'listingPrices', 'priceLists', 'salesTerms'],
  version: 9,
};

const IMPORT_DATABASE: LegacyDatabaseValue = {
  nodeStoreName: 'mapNodes',
  schemaVersion: 12,
  storeNames: [...CATALOG_DATABASE.storeNames, 'importJobs'],
  version: 10,
};

const createLegacyDatabase = (factory: IDBFactory, legacy: LegacyDatabaseValue = LEGACY_DATABASE): Promise<void> =>
  new Promise((resolve, reject) => {
    const request = factory.open(DATABASE_NAME, legacy.version);

    request.addEventListener('upgradeneeded', () => {
      for (const name of legacy.storeNames) {
        request.result.createObjectStore(name);
      }
    });
    request.addEventListener('success', () => {
      const database = request.result;
      const transaction = database.transaction([...legacy.storeNames], 'readwrite');

      transaction.objectStore(legacy.nodeStoreName).put(new Uint8Array([1, 2, 3]), 'legacy-node');
      transaction.objectStore('warehouses').put(new Uint8Array([4, 5, 6]), 'legacy-warehouse');
      transaction.objectStore('meta').put(legacy.schemaVersion, 'schemaVersion');
      transaction.objectStore('meta').put(createSeedSnapshot().meta, 'engineMeta');
      transaction.addEventListener('complete', () => {
        database.close();
        resolve();
      });
      transaction.addEventListener('error', () => {
        reject(transaction.error ?? new Error('The legacy database was not filled'));
      });
    });
    request.addEventListener('error', () => {
      reject(request.error ?? new Error('The legacy database did not open'));
    });
  });

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  for (const storage of openedStorages.splice(0)) {
    storage.close();
  }

  vi.restoreAllMocks();
});

describe('createIndexedDbStorage', () => {
  it('loads nothing from an empty database', async () => {
    const storage = await openStorage();

    expect(await storage.load()).toBeUndefined();
  });

  it('loads the snapshot written by replaceAll with every value type intact', async () => {
    const storage = await openStorage();
    const snapshot = createRichSnapshot();

    await storage.replaceAll(snapshot);

    expect(await storage.load()).toEqual(snapshot);
  });

  it('keeps the snapshot across a reopening of the database', async () => {
    const factory = new IDBFactory();
    const first = await openStorage(factory);
    const snapshot = createRichSnapshot();
    await first.replaceAll(snapshot);
    first.close();

    const second = await openStorage(factory);

    expect(await second.load()).toEqual(snapshot);
  });

  it('replaces the whole previous content on replaceAll', async () => {
    const storage = await openStorage();
    await storage.replaceAll(createRichSnapshot());
    const next = createSeedSnapshot();

    await storage.replaceAll(next);

    expect(await storage.load()).toEqual(next);
  });

  it('applies the puts, the deletes and the meta of a change set', async () => {
    const storage = await openStorage();
    const snapshot = createRichSnapshot();
    await storage.replaceAll(snapshot);
    const [firstOrganizationId] = [...snapshot.collections.organizations.keys()];
    const changeSet: EngineChangeSetValue = {
      deletes: { idempotency: ['key-2'], organizations: firstOrganizationId === undefined ? [] : [firstOrganizationId] },
      meta: { ...snapshot.meta, channelSeq: { 'org:alpha': 8n }, worldTimeMs: snapshot.meta.worldTimeMs + 1 },
      puts: {
        idempotency: new Map<string, StoredRecordValue>([['key-3', { attempts: 1n }]]),
        warehouses: new Map<string, StoredRecordValue>([['warehouse-new', { name: 'Склад 9', tags: ['a', 'b'] }]]),
      },
    };

    await storage.commit(changeSet);

    const loaded = await storage.load();
    expect(loaded?.meta).toEqual(changeSet.meta);
    expect(loaded?.schemaVersion).toBe(snapshot.schemaVersion);
    expect(loaded?.collections.idempotency).toEqual(
      new Map([['key-1', snapshot.collections.idempotency.get('key-1')], ['key-3', { attempts: 1n }]]),
    );
    expect(loaded?.collections.warehouses.get('warehouse-new')).toEqual({ name: 'Склад 9', tags: ['a', 'b'] });
    expect(loaded?.collections.organizations.size).toBe(snapshot.collections.organizations.size - 1);
    expect(loaded?.collections.users).toEqual(snapshot.collections.users);
  });

  it('overwrites an existing record on put', async () => {
    const storage = await openStorage();
    const snapshot = withRecords(createSeedSnapshot(), 'idempotency', [['key-1', { version: 1 }]]);
    await storage.replaceAll(snapshot);

    await storage.commit({
      deletes: {},
      meta: snapshot.meta,
      puts: { idempotency: new Map<string, StoredRecordValue>([['key-1', { version: 2 }]]) },
    });

    expect((await storage.load())?.collections.idempotency.get('key-1')).toEqual({ version: 2 });
  });

  it('changes only the meta on a checkpoint commit', async () => {
    const storage = await openStorage();
    const snapshot = createRichSnapshot();
    await storage.replaceAll(snapshot);
    const meta = { ...snapshot.meta, worldTimeMs: snapshot.meta.worldTimeMs + 60_000 };

    await storage.commit({ deletes: {}, meta, puts: {} });

    expect(await storage.load()).toEqual({ ...snapshot, meta });
  });

  it('keeps no record and no meta when a record in a later collection cannot be stored', async () => {
    const storage = await openStorage();
    const snapshot = createRichSnapshot();
    await storage.replaceAll(snapshot);

    await expect(storage.commit({
      deletes: { users: [...snapshot.collections.users.keys()] },
      meta: { ...snapshot.meta, worldTimeMs: snapshot.meta.worldTimeMs + 1 },
      puts: {
        organizations: new Map<string, StoredRecordValue>([['org-new', { name: 'new' }]]),
        warehouses: new Map<string, StoredRecordValue>([['warehouse-new', createUnclonableRecord()]]),
      },
    })).rejects.toThrow();

    expect(await storage.load()).toEqual(snapshot);
  });

  it('leaves an empty database empty when the first commit fails', async () => {
    const storage = await openStorage();
    const snapshot = createSeedSnapshot();

    await expect(storage.commit({
      deletes: {},
      meta: snapshot.meta,
      puts: { warehouses: new Map<string, StoredRecordValue>([['warehouse-new', createUnclonableRecord()]]) },
    })).rejects.toThrow();

    expect(await storage.load()).toBeUndefined();
  });

  it('stays usable after a failed commit', async () => {
    const storage = await openStorage();
    const snapshot = createRichSnapshot();
    await storage.replaceAll(snapshot);
    await expect(storage.commit({
      deletes: {},
      meta: snapshot.meta,
      puts: { warehouses: new Map<string, StoredRecordValue>([['warehouse-new', createUnclonableRecord()]]) },
    })).rejects.toThrow();
    const meta = { ...snapshot.meta, worldTimeMs: snapshot.meta.worldTimeMs + 1 };

    await storage.commit({ deletes: {}, meta, puts: {} });

    expect((await storage.load())?.meta).toEqual(meta);
  });

  it('keeps the previous snapshot when replaceAll fails midway', async () => {
    const storage = await openStorage();
    const snapshot = createRichSnapshot();
    await storage.replaceAll(snapshot);
    const broken = withRecords(createSeedSnapshot(), 'warehouses', [['warehouse-new', createUnclonableRecord()]]);

    await expect(storage.replaceAll(broken)).rejects.toThrow();

    expect(await storage.load()).toEqual(snapshot);
  });

  it('loads nothing after clear', async () => {
    const storage = await openStorage();
    await storage.replaceAll(createRichSnapshot());

    await storage.clear();

    expect(await storage.load()).toBeUndefined();
  });

  it('accepts a snapshot again after clear', async () => {
    const storage = await openStorage();
    await storage.replaceAll(createRichSnapshot());
    await storage.clear();
    const snapshot = createSeedSnapshot();

    await storage.replaceAll(snapshot);

    expect(await storage.load()).toEqual(snapshot);
  });

  it('rejects a snapshot whose header is incomplete', async () => {
    const factory = new IDBFactory();
    const storage = await openStorage(factory);
    const raw = await wrap(factory.open(DATABASE_NAME));
    expect(raw).toBeDefined();
    await raw?.put('meta', 2, 'schemaVersion');
    raw?.close();

    await expect(storage.load()).rejects.toThrow();
  });

  it('rejects a collection that holds a malformed record', async () => {
    const factory = new IDBFactory();
    const storage = await openStorage(factory);
    await storage.replaceAll(createSeedSnapshot());
    const raw = await wrap(factory.open(DATABASE_NAME));
    expect(raw).toBeDefined();
    await raw?.put('warehouses', 'not an object', 'broken');
    raw?.close();

    await expect(storage.load()).rejects.toThrow();
  });
});

describe('createIndexedDbStorage when another connection changes the version', () => {
  it('closes its connection and rejects later operations once another connection upgrades the database', async () => {
    const factory = new IDBFactory();
    const storage = await openStorage(factory);
    const snapshot = createSeedSnapshot();
    await storage.replaceAll(snapshot);

    const foreign = await openForeignConnection(factory, INDEXED_DB_VERSION + 1);

    expect(foreign.version).toBe(INDEXED_DB_VERSION + 1);
    expect(console.log).toHaveBeenCalledWith('> IndexedDbStorage -> versionchange:', expect.objectContaining({
      databaseName: DATABASE_NAME,
      newVersion: INDEXED_DB_VERSION + 1,
      oldVersion: INDEXED_DB_VERSION,
    }));
    await expect(storage.commit({ deletes: {}, meta: snapshot.meta, puts: {} })).rejects.toThrow();
    await expect(storage.replaceAll(snapshot)).rejects.toThrow();
    await expect(storage.load()).rejects.toThrow();
    foreign.close();
  });

  it('rejects the opening and logs when a connection without a versionchange handler holds the database', async () => {
    const factory = new IDBFactory();
    const foreign = await openForeignConnection(factory, INDEXED_DB_VERSION);

    await expect(createIndexedDbStorage({
      databaseName: DATABASE_NAME,
      factory,
      version: INDEXED_DB_VERSION + 1,
    })).rejects.toThrow();

    expect(console.log).toHaveBeenCalledWith('> IndexedDbStorage -> blocked:', expect.objectContaining({
      databaseName: DATABASE_NAME,
    }));
    foreign.close();
  });
});

const storePreviousWorld = async (
  factory: IDBFactory,
  databaseVersion: number,
  snapshot: EngineSnapshotValue,
  skippedStores: readonly string[],
): Promise<void> => {
  const request = factory.open(DATABASE_NAME, databaseVersion);
  request.addEventListener('upgradeneeded', () => {
    for (const [name, records] of Object.entries(snapshot.collections)) {
      if (name === 'profileRatings' || name === 'ratingChanges' || skippedStores.includes(name)) {
        continue;
      }
      const store = request.result.createObjectStore(name);
      for (const [id, record] of records) {
        store.put(record, id);
      }
    }
    const meta = request.result.createObjectStore('meta');
    meta.put(snapshot.schemaVersion, 'schemaVersion');
    meta.put(snapshot.meta, 'engineMeta');
  });
  const database = await wrap(request);
  if (database === undefined) {
    throw new Error('Expected the saved database');
  }
  database.close();
};

describe('createIndexedDbStorage over a database of the previous version', () => {
  it('migrates v29 to review storage and restores a published review after closing the database', async () => {
    const factory = new IDBFactory();
    const options = { epoch: TEST_ENGINE_EPOCH, isDemoWarehouseEnabled: true, realTime: createFakeRealTime() };
    const memory = createMemoryStorage();
    const source = await createEngine({ ...options, storage: memory });
    const previous = await memory.load();
    if (previous === undefined) {
      throw new Error('Missing previous world');
    }
    await storePreviousWorld(factory, 29, { ...previous, schemaVersion: 35 }, ['dealReviews']);
    const storage = await openStorage(factory);
    const engine = await createEngine({ ...options, storage });
    expectInitialRatingBackfill(await storage.load(), previous);

    const deal = [...previous.collections.deals.values()].map(TABLE_DEFINITIONS.deals.decode)
      .find(item => item.status === DealStatus.CLOSED && item.customerOrganizationId === SeedOrganizationId.CUSTOMER_1);
    if (deal === undefined) {
      throw new Error('Missing closed demo deal');
    }
    const caller = createEngineCaller(source).options(SeedUserId.ADMIN_1, SeedOrganizationId.CUSTOMER_1);
    const reviews = createClient(ReputationService, createEngineTransport(engine, true));
    const ratings = { value: { case: 'supplier', value: { documents: 4, quality: 5, timeliness: 3 } } } as const;
    const result = await reviews.createDealReview({
      dealId: deal.id, idempotencyKey: WAREHOUSE_KEY, ratings, targetOrganizationId: deal.supplierOrganizationId,
    }, caller);
    storage.close();

    const reopened = await openStorage(factory);
    const restarted = await createEngine({ ...options, storage: reopened });
    const restored = createClient(ReputationService, createEngineTransport(restarted, true));
    const { counterparties } = await restored.getDealReviewContext({ dealId: deal.id }, caller);
    expect(counterparties).toContainEqual(result.counterparty);
    expect((await restored.listOrganizationReviews({ organizationId: deal.supplierOrganizationId }, caller)).reviews)
      .toMatchObject([{ ratings }]);
    reopened.close();
  });

  it('adds expiry promotions to v28 and restores the supplier decision after restarting', async () => {
    const factory = new IDBFactory();
    const options = { epoch: TEST_ENGINE_EPOCH, isDemoWarehouseEnabled: true, realTime: createFakeRealTime() };
    const memory = createMemoryStorage();
    const initial = await createEngine({ ...options, storage: memory });
    const saved = await memory.load();
    if (saved === undefined) {
      throw new Error('Missing previous world');
    }
    await storePreviousWorld(factory, 28, { ...saved, schemaVersion: 34 }, ['expiryPromotions']);
    const storage = await openStorage(factory);
    const engine = await createEngine({ ...options, storage });
    expectInitialRatingBackfill(await storage.load(), saved);

    const warehouseId = SeedWarehouseId.SUPPLIER_1_WAREHOUSE_2;
    const caller = createEngineCaller(initial).options(SeedUserId.ADMIN_2, SeedOrganizationId.SUPPLIER_1);
    const promotions = createClient(WarehouseExpiryPromotionService, createEngineTransport(engine, true));
    const { items } = await promotions.listWarehouseExpiryPromotions({ warehouseId }, caller);
    const risk = items.find(item => item.offer !== undefined);
    if (risk?.offer === undefined) {
      throw new Error('Missing demo promotion');
    }
    await promotions.decideExpiryPromotion({
      batchId: risk.batchId, decision: ExpiryPromotionDecision.APPROVED, expectedVersion: 0n, idempotencyKey: WAREHOUSE_KEY,
      proposalToken: risk.offer.proposalToken, warehouseId,
    }, caller);
    storage.close();

    const reopened = await openStorage(factory);
    const restored = await createEngine({ ...options, storage: reopened });
    const restoredClient = createClient(WarehouseExpiryPromotionService, createEngineTransport(restored, true));
    const response = await restoredClient.listWarehouseExpiryPromotions({ warehouseId }, caller);
    expect(response.items.find(item => item.batchId === risk.batchId)).toMatchObject({
      decision: ExpiryPromotionDecision.APPROVED, decisionVersion: 1n,
    });
    reopened.close();
  });

  it('migrates a positive saved limit as off and preserves a manual receipt from v27', async () => {
    const factory = new IDBFactory();
    const options = { epoch: TEST_ENGINE_EPOCH, isDemoWarehouseEnabled: true, realTime: createFakeRealTime() };
    const memory = createMemoryStorage();
    const initial = await createEngine({ ...options, storage: memory });
    const { productId, tenantId, warehouseId } = WAREHOUSE_STOCK_FORECAST_DEMO;
    const pair = { productId, warehouseId };
    const caller = createEngineCaller(initial).options(SeedUserId.ADMIN_1, tenantId);
    const transport = createEngineTransport(initial, true);
    const policy = createClient(ReplenishmentPolicyService, transport);
    const proposals = createClient(ReplenishmentProposalService, transport);
    const autoApprovalLimit = rub(5_796_000n);
    await policy.saveReplenishmentPolicy({ ...pair, expectedVersion: 1n, idempotencyKey: WAREHOUSE_KEY,
      settings: { autoApprovalLimit, safetyStockDays: 1, targetStockDays: 6 } }, caller);
    const { proposal } = await proposals.getReplenishmentProposal(pair, caller);
    const request = { ...pair, calculationToken: proposal?.calculationToken ?? '', expectedTotal: autoApprovalLimit,
      idempotencyKey: 'bc4b9f56-ce75-4d5c-98e5-e7fb37434adb' };
    const { dealId } = await proposals.approveReplenishmentProposal(request, caller);
    const saved = await memory.load();
    if (saved === undefined) {
      throw new Error('Expected the previous world');
    }
    await storePreviousWorld(factory, 27, { ...saved, schemaVersion: 33 }, ['replenishmentAutoApprovals']);
    const storage = await openStorage(factory);
    const restored = await createEngine({ ...options, storage });
    expectInitialRatingBackfill(await storage.load(), saved);
    const restarted = createEngineTransport(restored, true);
    expect((await createClient(ReplenishmentPolicyService, restarted).getReplenishmentPolicy(pair, caller)).policy?.autoApprovalStatus)
      .toBe(ReplenishmentAutoApprovalStatus.OFF);
    expect((await createClient(ReplenishmentProposalService, restarted).getReplenishmentProposal(pair, caller)).proposal)
      .toMatchObject({ activeDealId: dealId, approvalMode: ReplenishmentApprovalMode.MANUAL });
  });

  it('adds private approval and notification stores to v26, preserving saved policy and restoring an accepted order', async () => {
    const factory = new IDBFactory();
    const realTime = createFakeRealTime();
    const options = { epoch: TEST_ENGINE_EPOCH, isDemoWarehouseEnabled: true, realTime };
    const memory = createMemoryStorage();
    const initial = await createEngine({ ...options, storage: memory });
    const { productId, tenantId, warehouseId } = WAREHOUSE_STOCK_FORECAST_DEMO;
    const pair = { productId, warehouseId };
    const caller = createEngineCaller(initial).options(SeedUserId.ADMIN_1, tenantId);
    const policy = createClient(ReplenishmentPolicyService, createEngineTransport(initial, true));
    await policy.saveReplenishmentPolicy({ ...pair, expectedVersion: 1n, idempotencyKey: WAREHOUSE_KEY,
      settings: { safetyStockDays: 1, targetStockDays: 6 } }, caller);
    const saved = await memory.load();
    if (saved === undefined) {
      throw new Error('Expected the starting replenishment world');
    }
    const previous = { ...saved, schemaVersion: 32 };
    await storePreviousWorld(factory, 26, previous, ['replenishmentApprovalReceipts', 'replenishmentNotificationEpisodes']);

    const storage = await openStorage(factory);
    const engine = await createEngine({ ...options, storage });
    expectInitialRatingBackfill(await storage.load(), { ...previous, schemaVersion: ENGINE_SCHEMA_VERSION });
    const service = createClient(ReplenishmentProposalService, createEngineTransport(engine, true));
    const { proposal } = await service.getReplenishmentProposal(pair, caller);
    const request = { ...pair, calculationToken: proposal?.calculationToken ?? '', expectedTotal: rub(5_796_000n),
      idempotencyKey: 'bc4b9f56-ce75-4d5c-98e5-e7fb37434adb' };
    const accepted = await service.approveReplenishmentProposal(request, caller);
    expect(accepted.dealId).not.toBe('');
    storage.close();

    const reopened = await openStorage(factory);
    const restarted = await createEngine({ ...options, storage: reopened });
    const reloaded = createClient(ReplenishmentProposalService, createEngineTransport(restarted, true));
    expect((await reloaded.getReplenishmentProposal(pair, caller)).proposal?.activeDealId).toBe(accepted.dealId);
    expect(await reloaded.approveReplenishmentProposal({ ...request, idempotencyKey: WAREHOUSE_KEY }, caller)).toEqual(accepted);
    expect((await reopened.load())?.collections.replenishmentApprovalReceipts.size).toBe(1);
  });

  it('adds an empty policy store to v25, preserves an open sensor alert and restores a saved policy and its replay', async () => {
    const factory = new IDBFactory();
    const seed = createSeedSnapshot();
    const { productId, tenantId, warehouseId } = WAREHOUSE_STOCK_FORECAST_DEMO;
    const channelId = 'sensor-channel';
    const alert = create(WarehouseSensorAlertSchema, { channelId, id: 'open-alert', openedAt: timestampFromMs(seed.meta.worldTimeMs),
      warehouseId, zoneCode: 'COLD-1', zoneId: 'cold-zone' });
    const products = new Map(seed.collections.products);
    products.set(productId, toBinary(ProductSchema, create(ProductSchema, { id: productId, tenantId })));
    const warehouseSensorAlerts = new Map([[channelId, {
      alertBytes: toBinary(WarehouseSensorAlertSchema, alert), id: channelId, lastSample: 12, tenantId, warehouseId,
    }]]);
    const legacy = { ...seed, collections: { ...seed.collections, products, warehouseSensorAlerts }, schemaVersion: 31 };
    await storePreviousWorld(factory, 25, legacy, ['replenishmentPolicies']);

    const storage = await openStorage(factory);
    const realTime = createFakeRealTime();
    const engine = await createEngine({ epoch: TEST_ENGINE_EPOCH, realTime, storage });
    const caller = createEngineCaller(engine).options(SeedUserId.ADMIN_1, tenantId);
    const pair = { productId, warehouseId };
    const client = createClient(ReplenishmentPolicyService, createEngineTransport(engine, true));
    expect(await storage.load()).toEqual({ ...legacy, schemaVersion: ENGINE_SCHEMA_VERSION });
    expect((await client.getReplenishmentPolicy(pair, caller)).policy).toBeUndefined();
    const request = { ...pair, expectedVersion: 0n, idempotencyKey: WAREHOUSE_KEY, settings: { safetyStockDays: 1, targetStockDays: 6 } };
    const saved = await client.saveReplenishmentPolicy(request, caller);
    expect(saved.policy?.version).toBe(1n);
    storage.close();

    const reopened = await openStorage(factory);
    const restarted = await createEngine({ epoch: TEST_ENGINE_EPOCH, realTime, storage: reopened });
    const reloaded = createClient(ReplenishmentPolicyService, createEngineTransport(restarted, true));
    expect((await reloaded.getReplenishmentPolicy(pair, caller)).policy).toEqual(saved.policy);
    expect(await reloaded.saveReplenishmentPolicy(request, caller)).toEqual(saved);
    expect((await reopened.load())?.collections.warehouseSensorAlerts).toEqual(warehouseSensorAlerts);
  });

  it('adds the private sensor store to v24 and preserves the saved world on reopening', async () => {
    const factory = new IDBFactory();
    const legacy = { ...createSeedSnapshot(), schemaVersion: 30 };
    await storePreviousWorld(factory, 24, legacy, ['warehouseSensorAlerts']);
    const storage = await openStorage(factory);
    await createEngine({ epoch: TEST_ENGINE_EPOCH, realTime: createFakeRealTime(), storage });
    expect(await storage.load()).toEqual({ ...legacy, schemaVersion: ENGINE_SCHEMA_VERSION });
    storage.close();
    const reopened = await openStorage(factory);
    expect(await reopened.load()).toEqual({ ...legacy, schemaVersion: ENGINE_SCHEMA_VERSION });
  });

  it('upgrades v23 atomically and resumes the occupied morning yard station after reopening', async () => {
    const seed = createSeedSnapshot();
    const warehouseId = SeedWarehouseId.CUSTOMER_1_WAREHOUSE_3;
    const task = create(ReceivingTaskSchema, {
      assigneeUserId: SeedUserId.WAREHOUSE_OPERATOR, id: 'task', status: ReceivingTaskStatus.IN_PROGRESS, version: 3, warehouseId,
    });
    const journal = create(YardDispatchEntrySchema, { id: 'entry', sequence: 12n, taskId: task.id, warehouseId });
    const scope = { lookupKey: SeedOrganizationId.CUSTOMER_1, scopeId: warehouseId };
    const legacy = {
      ...seed,
      collections: {
        ...seed.collections,
        warehouseEquipment: new Map(),
        warehouseInbound: new Map([[task.id, { ...scope, bytes: toBinary(ReceivingTaskSchema, task), id: task.id }]]),
        yardDispatchEntries: new Map([[journal.id, { ...scope, bytes: toBinary(YardDispatchEntrySchema, journal), id: journal.id }]]),
      },
      schemaVersion: 29,
    };
    const factory = new IDBFactory();
    await storePreviousWorld(factory, 23, legacy, ['warehouseEquipment']);
    const storage = await openStorage(factory);
    const realTime = createFakeRealTime();
    const options = {
      demoScenario: WAREHOUSE_YARD_MORNING, epoch: TEST_ENGINE_EPOCH, realTime, storage,
    } satisfies CreateEngineOptionsValue;
    const { replaceAll } = storage;
    vi.spyOn(storage, 'replaceAll').mockImplementationOnce(next => replaceAll(withRecords(next, 'warehouseEquipment', [
      [warehouseId, createUnclonableRecord()],
    ])));
    await expect(createEngine(options)).rejects.toMatchObject({ name: 'SeedLoadError' });
    expect(await storage.load()).toEqual(legacy);

    const engine = await createEngine(options);
    const upgraded = await storage.load();
    if (upgraded === undefined) {
      throw new Error('Expected the upgraded world');
    }
    expect({ ...upgraded.collections, warehouseEquipment: new Map() }).toEqual(legacy.collections);
    expect(upgraded.meta).toEqual(legacy.meta);
    expect(upgraded.schemaVersion).toBe(ENGINE_SCHEMA_VERSION);
    const migrated = readWarehouseEquipmentRecord(createEngineState(upgraded).read, warehouseId);
    expect(migrated?.equipment.map(({ unit }) => unit?.batteryPercent)).toEqual([18, 85]);
    expect(migrated?.equipment.map(({ unit }) => unit?.taskId)).toEqual([undefined, undefined]);

    realTime.advance(65_000);
    await engine.tick();
    const charging = await storage.load();
    if (charging === undefined) {
      throw new Error('Expected the saved charge');
    }
    const started = readWarehouseEquipmentRecord(createEngineState(charging).read, warehouseId);
    expect(started?.equipment[0]?.unit).toMatchObject({
      batteryPercent: 19, chargingStationId: started?.stations[0]?.id, status: WarehouseEquipmentStatus.CHARGING,
    });
    expect(started?.stations[0]?.equipmentId).toBe(started?.equipment[0]?.unit?.id);
    storage.close();

    const reopened = await openStorage(factory);
    const resumed = await createEngine({ ...options, storage: reopened });
    expect(await reopened.load()).toEqual(charging);
    realTime.advance(60_000);
    await resumed.tick();
    const latest = await reopened.load();
    if (latest === undefined) {
      throw new Error('Expected the resumed charge');
    }
    const continued = readWarehouseEquipmentRecord(createEngineState(latest).read, warehouseId);
    expect(continued?.equipment[0]?.unit?.batteryPercent).toBe(20);
    expect(continued?.stations).toEqual(started?.stations);
  });

  it.each([
    { databaseVersion: 21, schemaVersion: 26 },
    { databaseVersion: 22, schemaVersion: 27 },
  ])('migrates schema $schemaVersion without replacing the dock reservations and policy', async ({ databaseVersion, schemaVersion }) => {
    const factory = new IDBFactory();
    const seed = createSeedSnapshot();
    const warehouseId = SeedWarehouseId.CUSTOMER_1_WAREHOUSE_1;
    const startsAt = timestampFromMs(seed.meta.worldTimeMs + 120_000);
    const task = create(ReceivingTaskSchema, {
      dockSchedule: {
        preferredStartsAt: startsAt,
        reservation: { endsAt: timestampFromMs(seed.meta.worldTimeMs + 1_920_000), startsAt, unloadingPointId: 'dock-1' },
      },
      id: 'receiving-1',
      status: ReceivingTaskStatus.OPEN,
      version: 7,
      warehouseId,
      yardAdmissionStatus: YardAdmissionStatus.WAITING_DOCK,
    });
    const warehouseInbound = new Map([[
      task.id,
      { bytes: toBinary(ReceivingTaskSchema, task), id: task.id, lookupKey: SeedOrganizationId.CUSTOMER_1, scopeId: warehouseId },
    ]]);
    const session = { expiresAtMs: seed.meta.worldTimeMs + 300_000, id: 'receiving-1', layoutSessionId: 'lease-1', ownerKey: 'owner-1' };
    const warehouseLayoutSessions = new Map([[session.id, session]]);
    const policy = create(YardQueuePolicySchema, {
      organizationId: SeedOrganizationId.CUSTOMER_1,
      version: 1n,
      weights: {
        cargoUrgencyWeight: 55,
        deliveryWindowWeight: 25,
        explicitUrgencyWeight: 0,
        resourceAvailabilityWeight: 5,
        waitingTimeWeight: 10,
      },
    });
    const policyRecords = new Map([[policy.organizationId, toBinary(YardQueuePolicySchema, policy)]]);
    const priorCollections: EngineSnapshotValue['collections'] = {
      ...seed.collections,
      warehouseInbound,
      warehouseLayoutSessions,
      yardQueuePolicies: schemaVersion === 27 ? policyRecords : new Map(),
    };
    const skippedStores = ['warehouseEquipment', 'yardDispatchEntries'];
    if (schemaVersion === 26) {
      skippedStores.push('yardQueuePolicies');
    }
    await storePreviousWorld(factory, databaseVersion, { ...seed, collections: priorCollections, schemaVersion }, skippedStores);

    const storage = await openStorage(factory);
    await createEngine({ epoch: TEST_ENGINE_EPOCH, realTime: createFakeRealTime(), storage });
    const loaded = await storage.load();
    expect(loaded?.schemaVersion).toBe(ENGINE_SCHEMA_VERSION);
    expect(loaded).toEqual({
      collections: { ...priorCollections, yardDispatchEntries: new Map() },
      meta: seed.meta,
      schemaVersion: ENGINE_SCHEMA_VERSION,
    });
    const promoted = create(ReceivingTaskSchema, {
      id: 'receiving-2', status: ReceivingTaskStatus.OPEN, version: 8, warehouseId, yardAdmissionStatus: YardAdmissionStatus.WAITING_DOCK,
    });
    const entry = create(YardDispatchEntrySchema, {
      action: YardDispatchAction.PROMOTE,
      actorUserId: SeedUserId.ADMIN_1,
      after: { isManuallyPrioritized: true, taskVersion: 8, yardAdmissionStatus: YardAdmissionStatus.WAITING_DOCK },
      before: { taskVersion: 7, yardAdmissionStatus: YardAdmissionStatus.WAITING_DOCK },
      id: 'dispatch-entry-1',
      occurredAt: timestampFromMs(seed.meta.worldTimeMs),
      outcome: YardDispatchOutcome.WAITING,
      reason: 'Подтверждённая срочная приёмка',
      sequence: 1n,
      taskId: promoted.id,
      tenantId: policy.organizationId,
      warehouseId,
    });
    const mark = TABLE_DEFINITIONS.warehouseInbound.encode({
      bytes: toBinary(ReceivingTaskSchema, promoted),
      id: promoted.id,
      lookupKey: entry.tenantId,
      manualPrioritySequence: 1,
      scopeId: warehouseId,
    });
    const journal = TABLE_DEFINITIONS.yardDispatchEntries.encode({
      bytes: toBinary(YardDispatchEntrySchema, entry), id: entry.id, lookupKey: entry.tenantId, scopeId: warehouseId,
    });
    await storage.commit({
      deletes: {},
      meta: seed.meta,
      puts: {
        warehouseInbound: new Map([[promoted.id, mark]]),
        yardDispatchEntries: new Map([[entry.id, journal]]),
        yardQueuePolicies: schemaVersion === 26 ? policyRecords : new Map(),
      },
    });
    storage.close();

    const reopened = await openStorage(factory);
    const restored = await reopened.load();
    if (restored === undefined) {
      throw new Error('Expected the saved yard dispatch records');
    }
    const { read } = createEngineState(restored);
    expect(read.get('yardQueuePolicies', policy.organizationId)).toEqual(policy);
    expect(read.get('yardQueuePolicies', SeedOrganizationId.CUSTOMER_2)).toBeUndefined();
    expect(read.get('warehouseInbound', promoted.id)).toEqual(mark);
    expect(read.get('warehouseInbound', task.id)).toEqual(warehouseInbound.get(task.id));
    const entries = read.listBy('yardDispatchEntries', 'scopeId', warehouseId).map(row => fromBinary(YardDispatchEntrySchema, row.bytes));
    expect(entries).toEqual([entry]);
    expect(read.listBy('yardDispatchEntries', 'scopeId', SeedWarehouseId.CUSTOMER_1_WAREHOUSE_2)).toEqual([]);
  });

  it.each([
    { databaseVersion: 11, schemaVersion: 13 },
    { databaseVersion: 12, schemaVersion: 14 },
    { databaseVersion: 13, schemaVersion: 15 },
    { databaseVersion: 14, schemaVersion: 16 },
    { databaseVersion: 15, schemaVersion: 17 },
    { databaseVersion: 16, schemaVersion: 18 },
    { databaseVersion: 17, schemaVersion: 19 },
    { databaseVersion: 18, schemaVersion: 21 },
    { databaseVersion: 19, schemaVersion: 22 },
  ])('adds missing collections to v$databaseVersion and preserves prior records', async ({ databaseVersion, schemaVersion }) => {
    const factory = new IDBFactory();
    const seed = createSeedSnapshot();
    const bytes = Uint8Array.of(10, 1, 97);
    const outbound = { bytes, id: 'a', lookupKey: 'lookup', scopeId: 'scope' };
    const isBeforeDocuments = databaseVersion === 11;
    const hasPayments = databaseVersion >= 13;
    const hasFleet = databaseVersion >= 14;
    const hasMarketplace = databaseVersion >= 15;
    const hasStock = databaseVersion >= 18;
    const hasOutbound = databaseVersion >= 19;
    const request = factory.open(DATABASE_NAME, databaseVersion);
    request.addEventListener('upgradeneeded', () => {
      const missingStores = ['warehouseEquipment', 'warehouseInbound', 'yardDispatchEntries', 'yardQueuePolicies'];
      if (!hasOutbound) {
        missingStores.push('warehouseOutbound');
      }
      if (!hasStock) {
        missingStores.push('stockBalances', 'stockBatches', 'stockMovements');
      }
      if (databaseVersion < 17) {
        missingStores.push('warehouseTopologies');
      }
      if (databaseVersion < 16) {
        missingStores.push('trips');
      }
      if (!hasFleet) {
        missingStores.push('carrierLanes', 'drivers', 'vehicles');
      }
      if (!hasMarketplace) {
        missingStores.push('transportOffers', 'transportRequests');
      }
      if (isBeforeDocuments) {
        missingStores.push('documentNumbers', 'documents');
      }
      if (!hasPayments) {
        missingStores.push('payments');
      }
      for (const name of Object.keys(seed.collections).filter(name => !missingStores.includes(name))) {
        request.result.createObjectStore(name);
      }
      const meta = request.result.createObjectStore('meta');
      meta.put(schemaVersion, 'schemaVersion');
      meta.put(seed.meta, 'engineMeta');
      request.transaction?.objectStore('deals').put(bytes, 'a');
      if (hasStock) {
        request.transaction?.objectStore('stockBalances').put(bytes, 'a');
      }
      if (hasOutbound) {
        request.transaction?.objectStore('warehouseOutbound').put(outbound, 'a');
      }
      if (!isBeforeDocuments) {
        request.transaction?.objectStore('documents').put(bytes, 'a');
        request.transaction?.objectStore('documentNumbers').put(bytes, 'a');
      }
      if (hasPayments) {
        request.transaction?.objectStore('payments').put(bytes, 'a');
      }
      if (hasFleet) {
        request.transaction?.objectStore('drivers').put(bytes, 'a');
      }
      if (hasMarketplace) {
        request.transaction?.objectStore('transportOffers').put(bytes, 'a');
        request.transaction?.objectStore('transportRequests').put(bytes, 'a');
      }
    });
    const old = await new Promise<IDBDatabase>((resolve, reject) => {
      request.addEventListener('success', () => {
        resolve(request.result);
      });
      request.addEventListener('error', () => {
        reject(request.error ?? new Error('The previous test database did not open'));
      });
    });
    old.close();

    const storage = await openStorage(factory);
    const loaded = await storage.load();
    expect(loaded?.schemaVersion).toBe(databaseVersion < 13 ? 15 : schemaVersion);
    expect(loaded?.meta).toEqual(seed.meta);
    expect(loaded?.collections.warehouseTopologies).toEqual(new Map());
    expect(loaded?.collections.warehouseEquipment).toEqual(new Map());
    expect(loaded?.collections.stockBalances.get('a')).toEqual(hasStock ? bytes : undefined);
    expect(loaded?.collections.warehouseInbound).toEqual(new Map());
    expect(loaded?.collections.yardDispatchEntries).toEqual(new Map());
    expect(loaded?.collections.yardQueuePolicies).toEqual(new Map());
    expect(loaded?.collections.warehouseOutbound.get('a')).toEqual(hasOutbound ? outbound : undefined);
    expect(loaded?.collections.stockBatches).toEqual(new Map());
    expect(loaded?.collections.stockMovements).toEqual(new Map());
    expect(loaded?.collections.deals.get('a')).toEqual(bytes);
    expect(loaded?.collections.documents.get('a')).toEqual(isBeforeDocuments ? undefined : bytes);
    expect(loaded?.collections.documentNumbers.get('a')).toEqual(isBeforeDocuments ? undefined : bytes);
    expect(loaded?.collections.payments.get('a')).toEqual(hasPayments ? bytes : undefined);
    expect(loaded?.collections.carrierLanes).toEqual(new Map());
    expect(loaded?.collections.drivers.get('a')).toEqual(hasFleet ? bytes : undefined);
    expect(loaded?.collections.transportOffers.get('a')).toEqual(hasMarketplace ? bytes : undefined);
    expect(loaded?.collections.transportRequests.get('a')).toEqual(hasMarketplace ? bytes : undefined);
    expect(loaded?.collections.trips).toEqual(new Map());
    expect(loaded?.collections.vehicles).toEqual(new Map());
  });

  it('recreates the stores with the map nodes, drops the old records and stays writable after the upgrade', async () => {
    const factory = new IDBFactory();
    await createLegacyDatabase(factory);

    const storage = await openStorage(factory);
    const upgraded = await openForeignConnection(factory, INDEXED_DB_VERSION);
    const storeNames = Array.from(upgraded.objectStoreNames);
    upgraded.close();

    expect(INDEXED_DB_VERSION).toBeGreaterThan(LEGACY_DATABASE_VERSION);
    expect(storeNames).toContain('mapNodes');
    expect(storeNames).not.toContain('boardNodes');
    expect(await storage.load()).toBeUndefined();

    const snapshot = createSeedSnapshot();
    await storage.replaceAll(snapshot);
    const node = [...snapshot.collections.mapNodes.values()][0] ?? new Uint8Array();

    await storage.commit({
      deletes: {},
      meta: snapshot.meta,
      puts: { mapNodes: new Map<string, StoredRecordValue>([['added-node', node]]) },
    });
    const loaded = await storage.load();

    expect(loaded?.collections.mapNodes.has('added-node')).toBe(true);
    expect(loaded?.collections.mapNodes.size).toBe(snapshot.collections.mapNodes.size + 1);
    expect(loaded?.collections.warehouses.has('legacy-warehouse')).toBe(false);
    expect(loaded?.schemaVersion).toBe(snapshot.schemaVersion);
  });

  it('recreates version 10 stores with deals and product links and persists them', async () => {
    const factory = new IDBFactory();
    await createLegacyDatabase(factory, IMPORT_DATABASE);
    const storage = await openStorage(factory);
    expect(await storage.load()).toBeUndefined();
    const snapshot = createSeedSnapshot();
    await storage.replaceAll(snapshot);
    await storage.commit({
      deletes: {}, meta: snapshot.meta,
      puts: {
        dealReminderMarks: new Map<string, StoredRecordValue>([['deal', { id: 'deal' }]]),
        deals: new Map<string, StoredRecordValue>([['deal', new Uint8Array([1])]]),
        productLinks: new Map<string, StoredRecordValue>([['link', { id: 'link' }]]),
        supplyContracts: new Map<string, StoredRecordValue>([['contract', new Uint8Array([2])]]),
      },
    });
    const loaded = await storage.load();
    expect(loaded?.collections.deals.has('deal')).toBe(true);
    expect(loaded?.collections.supplyContracts.has('contract')).toBe(true);
    expect(loaded?.collections.productLinks.has('link')).toBe(true);
    expect(loaded?.collections.dealReminderMarks.has('deal')).toBe(true);
  });

  it('recreates version 9 stores with private imports and stays writable', async () => {
    const factory = new IDBFactory();
    await createLegacyDatabase(factory, CATALOG_DATABASE);
    const storage = await openStorage(factory);
    const upgraded = await openForeignConnection(factory, INDEXED_DB_VERSION);
    const storeNames = Array.from(upgraded.objectStoreNames);
    upgraded.close();
    expect(INDEXED_DB_VERSION).toBeGreaterThan(CATALOG_DATABASE.version);
    expect(storeNames).toContain('importJobs');
    expect(await storage.load()).toBeUndefined();
    const snapshot = createSeedSnapshot();
    await storage.replaceAll(snapshot);
    await storage.commit({
      deletes: {}, meta: snapshot.meta,
      puts: { importJobs: new Map<string, StoredRecordValue>([['import-job', { id: 'import-job' }]]) },
    });
    expect((await storage.load())?.collections.importJobs.has('import-job')).toBe(true);
  });

  it('recreates the stores with the catalog for a database of version 8 and stays writable after the upgrade', async () => {
    const factory = new IDBFactory();
    await createLegacyDatabase(factory, REQUISITES_DATABASE);

    const storage = await openStorage(factory);
    const upgraded = await openForeignConnection(factory, INDEXED_DB_VERSION);
    const storeNames = Array.from(upgraded.objectStoreNames);
    upgraded.close();

    expect(INDEXED_DB_VERSION).toBeGreaterThan(REQUISITES_DATABASE_VERSION);
    expect(storeNames).toEqual(expect.arrayContaining(['products', 'listings', 'listingPrices', 'priceLists', 'salesTerms']));
    expect(await storage.load()).toBeUndefined();

    const snapshot = createSeedSnapshot();
    await storage.replaceAll(snapshot);
    await storage.commit({
      deletes: {},
      meta: snapshot.meta,
      puts: {
        listingPrices: new Map<string, StoredRecordValue>([['added-listing', new Uint8Array([5])]]),
        listings: new Map<string, StoredRecordValue>([['added-listing', new Uint8Array([4])]]),
        priceLists: new Map<string, StoredRecordValue>([['added-price-list', new Uint8Array([3])]]),
        products: new Map<string, StoredRecordValue>([['added-product', new Uint8Array([2])]]),
        salesTerms: new Map<string, StoredRecordValue>([['added-organization', new Uint8Array([1])]]),
      },
    });
    const loaded = await storage.load();

    expect(loaded?.collections.products.has('added-product')).toBe(true);
    expect(loaded?.collections.listings.has('added-listing')).toBe(true);
    expect(loaded?.collections.listingPrices.has('added-listing')).toBe(true);
    expect(loaded?.collections.priceLists.has('added-price-list')).toBe(true);
    expect(loaded?.collections.salesTerms.has('added-organization')).toBe(true);
    expect(loaded?.collections.mapNodes.has('legacy-node')).toBe(false);
  });

  it('recreates the stores with the organization requisites for a database of version 7 and stays writable after the upgrade', async () => {
    const factory = new IDBFactory();
    await createLegacyDatabase(factory, SUPPORT_AUDIT_DATABASE);

    const storage = await openStorage(factory);
    const upgraded = await openForeignConnection(factory, INDEXED_DB_VERSION);
    const storeNames = Array.from(upgraded.objectStoreNames);
    upgraded.close();

    expect(INDEXED_DB_VERSION).toBeGreaterThan(SUPPORT_AUDIT_DATABASE_VERSION);
    expect(storeNames).toEqual(expect.arrayContaining(['organizationRequisites']));
    expect(await storage.load()).toBeUndefined();

    const snapshot = createSeedSnapshot();
    await storage.replaceAll(snapshot);
    await storage.commit({
      deletes: {},
      meta: snapshot.meta,
      puts: {
        organizationRequisites: new Map<string, StoredRecordValue>([['added-requisites', new Uint8Array([6])]]),
      },
    });
    const loaded = await storage.load();

    expect(loaded?.collections.organizationRequisites.has('added-requisites')).toBe(true);
    expect(loaded?.collections.mapNodes.has('legacy-node')).toBe(false);
  });

  it('recreates the stores with the support audit entries for a database of version 6 and stays writable after the upgrade', async () => {
    const factory = new IDBFactory();
    await createLegacyDatabase(factory, SUPPORT_TICKETS_DATABASE);

    const storage = await openStorage(factory);
    const upgraded = await openForeignConnection(factory, INDEXED_DB_VERSION);
    const storeNames = Array.from(upgraded.objectStoreNames);
    upgraded.close();

    expect(INDEXED_DB_VERSION).toBeGreaterThan(SUPPORT_TICKETS_DATABASE_VERSION);
    expect(storeNames).toEqual(expect.arrayContaining(['supportAuditEntries']));
    expect(await storage.load()).toBeUndefined();

    const snapshot = createSeedSnapshot();
    await storage.replaceAll(snapshot);
    await storage.commit({
      deletes: {},
      meta: snapshot.meta,
      puts: {
        supportAuditEntries: new Map<string, StoredRecordValue>([['added-entry', new Uint8Array([7])]]),
      },
    });
    const loaded = await storage.load();

    expect(loaded?.collections.supportAuditEntries.has('added-entry')).toBe(true);
    expect(loaded?.collections.mapNodes.has('legacy-node')).toBe(false);
  });

  it('recreates the stores with the support tickets for a database of version 5 and stays writable after the upgrade', async () => {
    const factory = new IDBFactory();
    await createLegacyDatabase(factory, SUPPORT_ACCESS_DATABASE);

    const storage = await openStorage(factory);
    const upgraded = await openForeignConnection(factory, INDEXED_DB_VERSION);
    const storeNames = Array.from(upgraded.objectStoreNames);
    upgraded.close();

    expect(INDEXED_DB_VERSION).toBeGreaterThan(SUPPORT_ACCESS_DATABASE_VERSION);
    expect(storeNames).toEqual(expect.arrayContaining(['supportTickets', 'supportTicketMessages', 'supportBotQueue']));
    expect(await storage.load()).toBeUndefined();

    const snapshot = createSeedSnapshot();
    await storage.replaceAll(snapshot);
    await storage.commit({
      deletes: {},
      meta: snapshot.meta,
      puts: {
        supportBotQueue: new Map<string, StoredRecordValue>([['added-ticket', { dueAtMs: 4_000, id: 'added-ticket' }]]),
        supportTicketMessages: new Map<string, StoredRecordValue>([['added-message', new Uint8Array([8])]]),
        supportTickets: new Map<string, StoredRecordValue>([['added-ticket', new Uint8Array([9])]]),
      },
    });
    const loaded = await storage.load();

    expect(loaded?.collections.supportBotQueue.get('added-ticket')).toEqual({ dueAtMs: 4_000, id: 'added-ticket' });
    expect(loaded?.collections.supportTicketMessages.has('added-message')).toBe(true);
    expect(loaded?.collections.supportTickets.has('added-ticket')).toBe(true);
    expect(loaded?.collections.mapNodes.has('legacy-node')).toBe(false);
  });

  it('recreates the stores with the support access sessions for a database of version 4 and stays writable after the upgrade', async () => {
    const factory = new IDBFactory();
    await createLegacyDatabase(factory, NOTIFICATIONS_DATABASE);

    const storage = await openStorage(factory);
    const upgraded = await openForeignConnection(factory, INDEXED_DB_VERSION);
    const storeNames = Array.from(upgraded.objectStoreNames);
    upgraded.close();

    expect(INDEXED_DB_VERSION).toBeGreaterThan(NOTIFICATIONS_DATABASE_VERSION);
    expect(storeNames).toContain('supportAccessSessions');
    expect(await storage.load()).toBeUndefined();

    const snapshot = createSeedSnapshot();
    await storage.replaceAll(snapshot);
    await storage.commit({
      deletes: {},
      meta: snapshot.meta,
      puts: { supportAccessSessions: new Map<string, StoredRecordValue>([['added-session', new Uint8Array([7])]]) },
    });
    const loaded = await storage.load();

    expect(loaded?.collections.supportAccessSessions.has('added-session')).toBe(true);
    expect(loaded?.collections.mapNodes.has('legacy-node')).toBe(false);
  });

  it('recreates the stores with the notifications for a database of version 3 and stays writable after the upgrade', async () => {
    const factory = new IDBFactory();
    await createLegacyDatabase(factory, ROUTE_LEGS_DATABASE);

    const storage = await openStorage(factory);
    const upgraded = await openForeignConnection(factory, INDEXED_DB_VERSION);
    const storeNames = Array.from(upgraded.objectStoreNames);
    upgraded.close();

    expect(INDEXED_DB_VERSION).toBeGreaterThan(ROUTE_LEGS_DATABASE_VERSION);
    expect(storeNames).toContain('notifications');
    expect(await storage.load()).toBeUndefined();

    const snapshot = createSeedSnapshot();
    await storage.replaceAll(snapshot);
    await storage.commit({
      deletes: {},
      meta: snapshot.meta,
      puts: { notifications: new Map<string, StoredRecordValue>([['added-notification', { id: 'added-notification' }]]) },
    });
    const loaded = await storage.load();

    expect(loaded?.collections.notifications.has('added-notification')).toBe(true);
    expect(loaded?.collections.mapNodes.has('legacy-node')).toBe(false);
  });

  it('recreates the stores with the route legs for a database of version 2 and stays writable after the upgrade', async () => {
    const factory = new IDBFactory();
    await createLegacyDatabase(factory, PREVIOUS_DATABASE);

    const storage = await openStorage(factory);
    const upgraded = await openForeignConnection(factory, INDEXED_DB_VERSION);
    const storeNames = Array.from(upgraded.objectStoreNames);
    upgraded.close();

    expect(INDEXED_DB_VERSION).toBeGreaterThan(PREVIOUS_DATABASE_VERSION);
    expect(storeNames).toContain('routeLegs');
    expect(await storage.load()).toBeUndefined();

    const snapshot = createSeedSnapshot();
    await storage.replaceAll(snapshot);
    const leg = [...snapshot.collections.routeLegs.values()][0] ?? new Uint8Array();

    await storage.commit({
      deletes: {},
      meta: snapshot.meta,
      puts: { routeLegs: new Map<string, StoredRecordValue>([['added-leg', leg]]) },
    });
    const loaded = await storage.load();

    expect(loaded?.collections.routeLegs.has('added-leg')).toBe(true);
    expect(loaded?.collections.routeLegs.size).toBe(snapshot.collections.routeLegs.size + 1);
    expect(loaded?.collections.mapNodes.has('legacy-node')).toBe(false);
  });

  it('upgrades once a tab of the previous version closes its connection on the versionchange event', async () => {
    const factory = new IDBFactory();
    await createLegacyDatabase(factory);
    const oldTab = await openForeignConnection(factory, LEGACY_DATABASE_VERSION);
    oldTab.addEventListener('versionchange', () => {
      oldTab.close();
    });

    const storage = await openStorage(factory);

    expect(await storage.load()).toBeUndefined();
  });
});

describe('createIndexedDbStorage with the engine', () => {
  const customerOptions = (caller: ReturnType<typeof createEngineCaller>): ReturnType<ReturnType<typeof createEngineCaller>['options']> =>
    caller.options(SeedUserId.ADMIN_1, SeedOrganizationId.CUSTOMER_1);

  it('lets a new engine on the same database see a warehouse created by the previous one', async () => {
    const factory = new IDBFactory();
    const firstEngine = await createEngine({
      epoch: TEST_ENGINE_EPOCH,
      realTime: createFakeRealTime(),
      storage: await openStorage(factory),
    });
    const firstCaller = createEngineCaller(firstEngine);
    const created = await firstCaller.organization.createWarehouse(createWarehouseRequest(WAREHOUSE_KEY), customerOptions(firstCaller));
    const createdId = created.warehouse?.id;

    const secondEngine = await createEngine({
      epoch: 'epoch-2',
      realTime: createFakeRealTime(),
      storage: await openStorage(factory),
    });
    const secondCaller = createEngineCaller(secondEngine);
    const listed = await secondCaller.organization.listWarehouses({}, customerOptions(secondCaller));

    expect(createdId).toBeDefined();
    expect(listed.warehouses.map(warehouse => warehouse.id)).toContain(createdId);
    expect(listed.warehouses).toHaveLength(4);
  });

  it('clears saved layout sessions when the reopened engine resets the world', async () => {
    const factory = new IDBFactory();
    const firstStorage = await openStorage(factory);
    const realTime = createFakeRealTime(0);
    await createEngine({ epoch: TEST_ENGINE_EPOCH, realTime, storage: firstStorage });
    const snapshot = await firstStorage.load();
    if (snapshot === undefined) {
      throw new Error('Expected the stored world');
    }

    const session = {
      expiresAtMs: 120_000,
      id: '1f276b5b-44c6-4e64-91c2-725d113b68f1',
      layoutSessionId: 'b4ec910e-0f6b-4572-a065-ba7a257d9ee7',
      ownerKey: 'a71f8f3b-297a-434c-818e-84518e1a5727',
    };
    await firstStorage.commit({
      deletes: {},
      meta: snapshot.meta,
      puts: { warehouseLayoutSessions: new Map([[session.id, session]]) },
    });
    firstStorage.close();

    const storage = await openStorage(factory);
    const engine = await createEngine({ epoch: 'reopened', realTime, storage });
    expect((await storage.load())?.collections.warehouseLayoutSessions.get(session.id)).toEqual(session);

    await engine.reset('reset');

    expect((await storage.load())?.collections.warehouseLayoutSessions).toEqual(new Map());
  });

  it('keeps the world time of a checkpoint across a restart of the engine', async () => {
    const factory = new IDBFactory();
    const realTime = createFakeRealTime();
    const firstEngine = await createEngine({
      epoch: TEST_ENGINE_EPOCH,
      realTime,
      storage: await openStorage(factory),
    });
    realTime.advance(30_000);
    await firstEngine.checkpoint();
    const { worldTimeMs } = firstEngine.getClockSnapshot();

    const secondEngine = await createEngine({
      epoch: 'epoch-2',
      realTime: createFakeRealTime(),
      storage: await openStorage(factory),
    });

    expect(secondEngine.getClockSnapshot().worldTimeMs).toBeGreaterThanOrEqual(worldTimeMs);
  });

  it('starts on the starting data when the database of the previous version holds a snapshot of the old schema', async () => {
    const factory = new IDBFactory();
    await createLegacyDatabase(factory);
    const storage = await openStorage(factory);
    const engine = await createEngine({
      epoch: TEST_ENGINE_EPOCH,
      realTime: createFakeRealTime(),
      storage,
    });
    const caller = createEngineCaller(engine);
    const listed = await caller.organization.listWarehouses({}, customerOptions(caller));
    const stored = await storage.load();
    const seed = createSeedSnapshot();

    expect(listed.warehouses).toHaveLength(3);
    expect(stored?.collections.mapNodes.size).toBe(seed.collections.mapNodes.size);
    expect(stored?.collections.mapNodes.has('legacy-node')).toBe(false);
    expect(stored?.collections.warehouses.has('legacy-warehouse')).toBe(false);
  });

  it('starts on the starting data with the route legs when the database of version 2 holds a snapshot without them', async () => {
    const factory = new IDBFactory();
    await createLegacyDatabase(factory, PREVIOUS_DATABASE);
    const storage = await openStorage(factory);
    await createEngine({
      epoch: TEST_ENGINE_EPOCH,
      realTime: createFakeRealTime(),
      storage,
    });
    const stored = await storage.load();
    const seed = createSeedSnapshot();

    expect(stored?.collections.routeLegs.size).toBe(seed.collections.routeLegs.size);
    expect(stored?.collections.mapNodes.has('legacy-node')).toBe(false);
    expect(stored?.collections.warehouses.has('legacy-warehouse')).toBe(false);
  });
});
