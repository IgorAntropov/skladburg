import type {
  EngineChangeSetValue,
  EngineCollectionName,
  EngineCollectionValue,
  EngineMetaValue,
  EngineSnapshotValue,
} from '../ports/index';
import type {
  IStateReader,
  OverlaysValue,
  TablesValue,
} from './stateReader';
import type {
  TableName,
  TableRecordsValue,
} from './tables';

import {
  createEmptyCollections,
  ENGINE_COLLECTION_NAMES,
} from '../ports/index';
import { isSameMeta } from './metaEquality';
import { ENGINE_SCHEMA_VERSION } from './schemaVersion';
import { createReader } from './stateReader';
import { createTable } from './table';
import { TABLE_DEFINITIONS } from './tables';

export interface CheckpointOutcomeValue {
  apply: () => void;
  changeSet: EngineChangeSetValue | undefined;
}

export interface IEngineState {
  getChannelSeq: (channel: string) => bigint;
  getMeta: () => EngineMetaValue;
  prepareCheckpoint: (worldTimeMs: number, readLiveMeta: () => LiveMetaValue) => CheckpointOutcomeValue;
  read: IStateReader;
  replaceAll: (snapshot: EngineSnapshotValue) => void;
  toSnapshot: (volatileMeta: VolatileMetaValue) => EngineSnapshotValue;
  transact: <TResult>(
    worldTimeMs: number,
    work: (transaction: IStateTransaction) => TResult,
    readLiveMeta: () => LiveMetaValue,
  ) => TransactionOutcomeValue<TResult>;
}

export interface IStateTransaction extends IStateReader {
  delete: (table: TableName, id: string) => void;
  nextChannelSeq: (channel: string) => bigint;
  put: <TName extends TableName>(table: TName, record: TableRecordsValue[TName]) => void;
  readonly worldTimeMs: number;
}

export type LiveMetaValue = Pick<EngineMetaValue, 'randomState' | 'schedulerDueAtMs' | 'timeScale' | 'traceRandomState'>;

export interface TransactionOutcomeValue<TResult> extends CheckpointOutcomeValue {
  result: TResult;
}

export type VolatileMetaValue = LiveMetaValue & Pick<EngineMetaValue, 'worldTimeMs'>;

const createTables = (): TablesValue => ({
  carrierLanes: createTable(TABLE_DEFINITIONS.carrierLanes),
  cities: createTable(TABLE_DEFINITIONS.cities),
  dealReminderMarks: createTable(TABLE_DEFINITIONS.dealReminderMarks),
  deals: createTable(TABLE_DEFINITIONS.deals),
  documentNumbers: createTable(TABLE_DEFINITIONS.documentNumbers),
  documents: createTable(TABLE_DEFINITIONS.documents),
  drivers: createTable(TABLE_DEFINITIONS.drivers),
  idempotency: createTable(TABLE_DEFINITIONS.idempotency),
  importJobs: createTable(TABLE_DEFINITIONS.importJobs),
  listingPrices: createTable(TABLE_DEFINITIONS.listingPrices),
  listings: createTable(TABLE_DEFINITIONS.listings),
  mapNodes: createTable(TABLE_DEFINITIONS.mapNodes),
  memberships: createTable(TABLE_DEFINITIONS.memberships),
  notifications: createTable(TABLE_DEFINITIONS.notifications),
  organizationRequisites: createTable(TABLE_DEFINITIONS.organizationRequisites),
  organizations: createTable(TABLE_DEFINITIONS.organizations),
  organizationSettings: createTable(TABLE_DEFINITIONS.organizationSettings),
  payments: createTable(TABLE_DEFINITIONS.payments),
  personas: createTable(TABLE_DEFINITIONS.personas),
  priceLists: createTable(TABLE_DEFINITIONS.priceLists),
  productLinks: createTable(TABLE_DEFINITIONS.productLinks),
  products: createTable(TABLE_DEFINITIONS.products),
  replenishmentApprovalReceipts: createTable(TABLE_DEFINITIONS.replenishmentApprovalReceipts),
  replenishmentNotificationEpisodes: createTable(TABLE_DEFINITIONS.replenishmentNotificationEpisodes),
  replenishmentPolicies: createTable(TABLE_DEFINITIONS.replenishmentPolicies),
  roles: createTable(TABLE_DEFINITIONS.roles),
  routeLegs: createTable(TABLE_DEFINITIONS.routeLegs),
  salesTerms: createTable(TABLE_DEFINITIONS.salesTerms),
  spheres: createTable(TABLE_DEFINITIONS.spheres),
  stockBalances: createTable(TABLE_DEFINITIONS.stockBalances),
  stockBatches: createTable(TABLE_DEFINITIONS.stockBatches),
  stockMovements: createTable(TABLE_DEFINITIONS.stockMovements),
  supplyContracts: createTable(TABLE_DEFINITIONS.supplyContracts),
  supportAccessSessions: createTable(TABLE_DEFINITIONS.supportAccessSessions),
  supportAuditEntries: createTable(TABLE_DEFINITIONS.supportAuditEntries),
  supportBotQueue: createTable(TABLE_DEFINITIONS.supportBotQueue),
  supportTicketMessages: createTable(TABLE_DEFINITIONS.supportTicketMessages),
  supportTickets: createTable(TABLE_DEFINITIONS.supportTickets),
  transportOffers: createTable(TABLE_DEFINITIONS.transportOffers),
  transportRequests: createTable(TABLE_DEFINITIONS.transportRequests),
  trips: createTable(TABLE_DEFINITIONS.trips),
  users: createTable(TABLE_DEFINITIONS.users),
  vehicles: createTable(TABLE_DEFINITIONS.vehicles),
  warehouseEquipment: createTable(TABLE_DEFINITIONS.warehouseEquipment),
  warehouseInbound: createTable(TABLE_DEFINITIONS.warehouseInbound),
  warehouseLayoutSessions: createTable(TABLE_DEFINITIONS.warehouseLayoutSessions),
  warehouseOutbound: createTable(TABLE_DEFINITIONS.warehouseOutbound),
  warehouses: createTable(TABLE_DEFINITIONS.warehouses),
  warehouseSensorAlerts: createTable(TABLE_DEFINITIONS.warehouseSensorAlerts),
  warehouseTopologies: createTable(TABLE_DEFINITIONS.warehouseTopologies),
  yardDispatchEntries: createTable(TABLE_DEFINITIONS.yardDispatchEntries),
  yardQueuePolicies: createTable(TABLE_DEFINITIONS.yardQueuePolicies),
});

const createOverlays = (tables: TablesValue): OverlaysValue => ({
  carrierLanes: tables.carrierLanes.createOverlay(),
  cities: tables.cities.createOverlay(),
  dealReminderMarks: tables.dealReminderMarks.createOverlay(),
  deals: tables.deals.createOverlay(),
  documentNumbers: tables.documentNumbers.createOverlay(),
  documents: tables.documents.createOverlay(),
  drivers: tables.drivers.createOverlay(),
  idempotency: tables.idempotency.createOverlay(),
  importJobs: tables.importJobs.createOverlay(),
  listingPrices: tables.listingPrices.createOverlay(),
  listings: tables.listings.createOverlay(),
  mapNodes: tables.mapNodes.createOverlay(),
  memberships: tables.memberships.createOverlay(),
  notifications: tables.notifications.createOverlay(),
  organizationRequisites: tables.organizationRequisites.createOverlay(),
  organizations: tables.organizations.createOverlay(),
  organizationSettings: tables.organizationSettings.createOverlay(),
  payments: tables.payments.createOverlay(),
  personas: tables.personas.createOverlay(),
  priceLists: tables.priceLists.createOverlay(),
  productLinks: tables.productLinks.createOverlay(),
  products: tables.products.createOverlay(),
  replenishmentApprovalReceipts: tables.replenishmentApprovalReceipts.createOverlay(),
  replenishmentNotificationEpisodes: tables.replenishmentNotificationEpisodes.createOverlay(),
  replenishmentPolicies: tables.replenishmentPolicies.createOverlay(),
  roles: tables.roles.createOverlay(),
  routeLegs: tables.routeLegs.createOverlay(),
  salesTerms: tables.salesTerms.createOverlay(),
  spheres: tables.spheres.createOverlay(),
  stockBalances: tables.stockBalances.createOverlay(),
  stockBatches: tables.stockBatches.createOverlay(),
  stockMovements: tables.stockMovements.createOverlay(),
  supplyContracts: tables.supplyContracts.createOverlay(),
  supportAccessSessions: tables.supportAccessSessions.createOverlay(),
  supportAuditEntries: tables.supportAuditEntries.createOverlay(),
  supportBotQueue: tables.supportBotQueue.createOverlay(),
  supportTicketMessages: tables.supportTicketMessages.createOverlay(),
  supportTickets: tables.supportTickets.createOverlay(),
  transportOffers: tables.transportOffers.createOverlay(),
  transportRequests: tables.transportRequests.createOverlay(),
  trips: tables.trips.createOverlay(),
  users: tables.users.createOverlay(),
  vehicles: tables.vehicles.createOverlay(),
  warehouseEquipment: tables.warehouseEquipment.createOverlay(),
  warehouseInbound: tables.warehouseInbound.createOverlay(),
  warehouseLayoutSessions: tables.warehouseLayoutSessions.createOverlay(),
  warehouseOutbound: tables.warehouseOutbound.createOverlay(),
  warehouses: tables.warehouses.createOverlay(),
  warehouseSensorAlerts: tables.warehouseSensorAlerts.createOverlay(),
  warehouseTopologies: tables.warehouseTopologies.createOverlay(),
  yardDispatchEntries: tables.yardDispatchEntries.createOverlay(),
  yardQueuePolicies: tables.yardQueuePolicies.createOverlay(),
});

export const createEngineState = (initial: EngineSnapshotValue): IEngineState => {
  const tables = createTables();
  let meta: EngineMetaValue = structuredClone(initial.meta);
  let revision = 0;

  const loadSnapshot = (snapshot: EngineSnapshotValue): void => {
    for (const name of ENGINE_COLLECTION_NAMES) {
      tables[name].load(snapshot.collections[name]);
    }

    meta = structuredClone(snapshot.meta);
    revision += 1;
  };

  const read = createReader(tables, createOverlays(tables));

  const getChannelSeq = (channel: string): bigint => meta.channelSeq[channel] ?? 0n;

  const toSnapshot = (volatileMeta: VolatileMetaValue): EngineSnapshotValue => {
    const collections = createEmptyCollections();

    for (const name of ENGINE_COLLECTION_NAMES) {
      collections[name] = tables[name].encodeAll();
    }

    return {
      collections,
      meta: { ...structuredClone(meta), ...structuredClone(volatileMeta) },
      schemaVersion: ENGINE_SCHEMA_VERSION,
    };
  };

  const createApply = (baseRevision: number, changeSet: EngineChangeSetValue, applyRecords: () => void): (() => void) => () => {
    if (revision !== baseRevision) {
      throw new Error('The state changed after the transaction was prepared');
    }

    applyRecords();
    meta = structuredClone(changeSet.meta);
    revision += 1;
  };

  const transact = <TResult>(
    worldTimeMs: number,
    work: (transaction: IStateTransaction) => TResult,
    readLiveMeta: () => LiveMetaValue,
  ): TransactionOutcomeValue<TResult> => {
    const overlays = createOverlays(tables);
    const pendingSeq = new Map<string, bigint>();
    const baseRevision = revision;

    const transaction: IStateTransaction = {
      ...createReader(tables, overlays),
      delete: (table, id) => {
        overlays[table].entries.set(id, undefined);
      },
      nextChannelSeq: (channel) => {
        const next = (pendingSeq.get(channel) ?? getChannelSeq(channel)) + 1n;
        pendingSeq.set(channel, next);

        return next;
      },
      put: (table, record) => {
        const { definition } = tables[table];

        if (definition.getId(record) === '') {
          throw new Error(`Cannot put a ${table} record without an id`);
        }

        overlays[table].entries.set(definition.getId(record), definition.clone(record));
      },
      worldTimeMs,
    };

    const result = work(transaction);
    const puts: Partial<Record<EngineCollectionName, EngineCollectionValue>> = {};
    const deletes: Partial<Record<EngineCollectionName, readonly string[]>> = {};

    for (const name of ENGINE_COLLECTION_NAMES) {
      const change = overlays[name].describeChange();

      if (change.puts.size > 0) {
        puts[name] = change.puts;
      }

      if (change.deletes.length > 0) {
        deletes[name] = change.deletes;
      }
    }

    const hasChanges = pendingSeq.size > 0 || Object.keys(puts).length > 0 || Object.keys(deletes).length > 0;

    if (!hasChanges) {
      return { apply: () => undefined, changeSet: undefined, result };
    }

    const changeSet: EngineChangeSetValue = {
      deletes,
      meta: {
        ...structuredClone(meta),
        ...structuredClone(readLiveMeta()),
        channelSeq: { ...meta.channelSeq, ...Object.fromEntries(pendingSeq) },
        worldTimeMs,
      },
      puts,
    };

    const apply = createApply(baseRevision, changeSet, () => {
      for (const name of ENGINE_COLLECTION_NAMES) {
        overlays[name].apply();
      }
    });

    return { apply, changeSet, result };
  };

  const prepareCheckpoint = (worldTimeMs: number, readLiveMeta: () => LiveMetaValue): CheckpointOutcomeValue => {
    const nextMeta: EngineMetaValue = {
      ...structuredClone(meta),
      ...structuredClone(readLiveMeta()),
      worldTimeMs,
    };

    if (isSameMeta(meta, nextMeta)) {
      return { apply: () => undefined, changeSet: undefined };
    }

    const changeSet: EngineChangeSetValue = { deletes: {}, meta: nextMeta, puts: {} };

    return { apply: createApply(revision, changeSet, () => undefined), changeSet };
  };

  loadSnapshot(initial);

  return {
    getChannelSeq,
    getMeta: () => structuredClone(meta),
    prepareCheckpoint,
    read,
    replaceAll: loadSnapshot,
    toSnapshot,
    transact,
  };
};
