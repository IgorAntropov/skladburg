import type { DemoScenarioValue } from '../../protocol/demoScenario';
import type { EngineSnapshotValue } from '../ports/index';

import { addSeedWarehouseEquipment } from '../seed/seedWarehouseEquipment';
import { ENGINE_SCHEMA_VERSION } from '../state/schemaVersion';
import { addWarehouseStaff } from './migrateWarehouseStaff';
import { addWarehouseTopologies } from './migrateWarehouseTopologies';

const PRE_FLEET_SCHEMA_VERSION = 15;
const PRE_TRIPS_SCHEMA_VERSION = 17;
const PRE_TOPOLOGY_SCHEMA_VERSION = 18;
const PRE_STOCK_SCHEMA_VERSION = 19;
const PRE_WAREHOUSE_IMPORT_SCHEMA_VERSION = 20;
const PRE_WAREHOUSE_OUTBOUND_SCHEMA_VERSION = 21;
const PRE_WAREHOUSE_INBOUND_SCHEMA_VERSION = 22;
const PRE_RECEIPT_SETTLEMENT_SCHEMA_VERSION = 23;
const PRE_WAREHOUSE_LAYOUT_SESSIONS_SCHEMA_VERSION = 24;
const PRE_WAREHOUSE_LAYOUT_DRAFTS_SCHEMA_VERSION = 25;
const PRE_YARD_QUEUE_POLICY_SCHEMA_VERSION = 26;
const PRE_YARD_DISPATCH_SCHEMA_VERSION = 27;
const PRE_WAREHOUSE_EQUIPMENT_SCHEMA_VERSION = 29;
const PRE_REPLENISHMENT_POLICY_SCHEMA_VERSION = 31;
const PRE_REPLENISHMENT_APPROVAL_SCHEMA_VERSION = 32;
const PRE_REPLENISHMENT_AUTO_APPROVAL_SCHEMA_VERSION = 33;
const PRE_EXPIRY_PROMOTION_SCHEMA_VERSION = 34;
const PRE_DEAL_REVIEW_SCHEMA_VERSION = 35;
const PRE_RATING_SCHEMA_VERSION = 36;

const addStockCollections = (snapshot: EngineSnapshotValue): EngineSnapshotValue => ({
  ...snapshot,
  collections: {
    ...snapshot.collections,
    stockBalances: new Map(),
    stockBatches: new Map(),
    stockMovements: new Map(),
    warehouseOutbound: new Map(),
  },
});

const migrateWarehouseState = async (stored: EngineSnapshotValue): Promise<EngineSnapshotValue> => {
  if (stored.schemaVersion === 28) {
    return { ...stored, schemaVersion: ENGINE_SCHEMA_VERSION };
  }
  const withYardDispatchEntries: EngineSnapshotValue = {
    ...stored,
    collections: { ...stored.collections, yardDispatchEntries: new Map() },
    schemaVersion: ENGINE_SCHEMA_VERSION,
  };
  if (stored.schemaVersion === PRE_YARD_DISPATCH_SCHEMA_VERSION) {
    return withYardDispatchEntries;
  }

  const withYardQueuePolicies: EngineSnapshotValue = {
    ...withYardDispatchEntries,
    collections: { ...withYardDispatchEntries.collections, yardQueuePolicies: new Map() },
  };
  if (stored.schemaVersion === PRE_WAREHOUSE_LAYOUT_DRAFTS_SCHEMA_VERSION
    || stored.schemaVersion === PRE_YARD_QUEUE_POLICY_SCHEMA_VERSION) {
    return withYardQueuePolicies;
  }

  const current: EngineSnapshotValue = {
    ...withYardQueuePolicies,
    collections: { ...withYardQueuePolicies.collections, warehouseLayoutSessions: new Map() },
  };

  if (stored.schemaVersion === PRE_WAREHOUSE_LAYOUT_SESSIONS_SCHEMA_VERSION) {
    return current;
  }

  if (stored.schemaVersion === PRE_RECEIPT_SETTLEMENT_SCHEMA_VERSION) {
    if (stored.collections.warehouseInbound.size === 0) {
      return current;
    }
    const { migrateReceiptDocuments } = await import('./migrateReceiptDocuments');
    return migrateReceiptDocuments(current);
  }

  const snapshot: EngineSnapshotValue = {
    ...current,
    collections: { ...current.collections, warehouseInbound: new Map() },
  };

  if (stored.schemaVersion === PRE_WAREHOUSE_INBOUND_SCHEMA_VERSION) {
    return snapshot;
  }

  if (stored.schemaVersion === PRE_WAREHOUSE_IMPORT_SCHEMA_VERSION || stored.schemaVersion === PRE_WAREHOUSE_OUTBOUND_SCHEMA_VERSION) {
    return { ...snapshot, collections: { ...snapshot.collections, warehouseOutbound: new Map() } };
  }

  if (stored.schemaVersion === PRE_STOCK_SCHEMA_VERSION) {
    return addStockCollections(snapshot);
  }

  if (stored.schemaVersion === PRE_TOPOLOGY_SCHEMA_VERSION) {
    return addStockCollections(addWarehouseTopologies(snapshot));
  }

  const collections = stored.schemaVersion === PRE_TRIPS_SCHEMA_VERSION
    ? snapshot.collections
    : { ...snapshot.collections, transportOffers: new Map(), transportRequests: new Map() };
  let migrated: EngineSnapshotValue = {
    ...snapshot,
    collections: { ...collections, trips: new Map(), warehouseTopologies: new Map() },
  };

  if (stored.schemaVersion === PRE_FLEET_SCHEMA_VERSION) {
    migrated = (await import('../seed/seedFleet')).addSeedFleet(migrated);
  }

  if (collections.transportRequests.size > 0) {
    migrated = (await import('./migrateTripRecords')).addTripRecords(migrated);
  }

  return addStockCollections(addWarehouseTopologies(migrated));
};

const migratePreviousSnapshot = async (
  stored: EngineSnapshotValue,
  scenario: DemoScenarioValue | undefined,
): Promise<EngineSnapshotValue> => {
  const withReviews = { ...stored, collections: { ...stored.collections, dealReviews: new Map() } };
  if (stored.schemaVersion === PRE_DEAL_REVIEW_SCHEMA_VERSION) {
    return { ...withReviews, schemaVersion: ENGINE_SCHEMA_VERSION };
  }
  const withPromotions = { ...withReviews, collections: { ...withReviews.collections, expiryPromotions: new Map() } };
  if (stored.schemaVersion === PRE_EXPIRY_PROMOTION_SCHEMA_VERSION) {
    return { ...withPromotions, schemaVersion: ENGINE_SCHEMA_VERSION };
  }
  const withAutoApproval = { ...withPromotions, collections: { ...withPromotions.collections, replenishmentAutoApprovals: new Map() } };
  if (stored.schemaVersion === PRE_REPLENISHMENT_AUTO_APPROVAL_SCHEMA_VERSION) {
    return { ...withAutoApproval, schemaVersion: ENGINE_SCHEMA_VERSION };
  }
  const withReplenishmentApprovals = {
    ...withAutoApproval,
    collections: {
      ...withAutoApproval.collections, replenishmentApprovalReceipts: new Map(), replenishmentNotificationEpisodes: new Map(),
    },
  };
  if (stored.schemaVersion === PRE_REPLENISHMENT_APPROVAL_SCHEMA_VERSION) {
    return { ...withReplenishmentApprovals, schemaVersion: ENGINE_SCHEMA_VERSION };
  }
  const withReplenishmentPolicies = {
    ...withReplenishmentApprovals,
    collections: { ...withReplenishmentApprovals.collections, replenishmentPolicies: new Map() },
  };
  if (stored.schemaVersion === PRE_REPLENISHMENT_POLICY_SCHEMA_VERSION) {
    return { ...withReplenishmentPolicies, schemaVersion: ENGINE_SCHEMA_VERSION };
  }
  const snapshot = {
    ...withReplenishmentPolicies,
    collections: { ...withReplenishmentPolicies.collections, warehouseSensorAlerts: new Map() },
  };
  if (snapshot.schemaVersion === 30) {
    return { ...snapshot, schemaVersion: ENGINE_SCHEMA_VERSION };
  }
  const world = snapshot.schemaVersion === PRE_WAREHOUSE_EQUIPMENT_SCHEMA_VERSION
    ? { ...snapshot, schemaVersion: ENGINE_SCHEMA_VERSION }
    : addWarehouseStaff(await migrateWarehouseState(snapshot));
  return addSeedWarehouseEquipment(world, scenario);
};

export const migrateStoredSnapshot = async (
  stored: EngineSnapshotValue,
  scenario: DemoScenarioValue | undefined,
): Promise<EngineSnapshotValue> => {
  const emptyRatings = { ...stored, collections: { ...stored.collections, profileRatings: new Map(), ratingChanges: new Map() } };
  const migrated = stored.schemaVersion === PRE_RATING_SCHEMA_VERSION
    ? { ...emptyRatings, schemaVersion: ENGINE_SCHEMA_VERSION }
    : await migratePreviousSnapshot(emptyRatings, scenario);
  if (migrated.collections.deals.size === 0 && migrated.collections.dealReviews.size === 0) {
    return migrated;
  }

  const [{ createEngineState }, { initializeOrganizationRatings }] = await Promise.all([
    import('../state/engineState'),
    import('../modules/reputation/organizationRatings'),
  ]);
  const state = createEngineState(migrated);
  const outcome = state.transact(migrated.meta.worldTimeMs, initializeOrganizationRatings, () => migrated.meta);
  outcome.apply();
  return state.toSnapshot(migrated.meta);
};
