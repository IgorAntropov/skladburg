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
  TableDefinitionsValue,
  TableIndexesValue,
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
  beginTransaction: (worldTimeMs: number) => OpenTransactionValue;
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

interface OpenTransactionValue {
  finish: <TResult>(result: TResult, readLiveMeta: () => LiveMetaValue) => TransactionOutcomeValue<TResult>;
  getChangedIds: (tables: readonly TableName[]) => ReadonlyMap<TableName, readonly string[]>;
  transaction: IStateTransaction;
}

const createTables = (): TablesValue => {
  const tables: Record<string, unknown> = {};
  const addTable = <TName extends TableName>(name: TName, definition: TableDefinitionsValue[TName]): void => {
    tables[name] = createTable<TableRecordsValue[TName], TableIndexesValue[TName]>(definition);
  };
  for (const name of ENGINE_COLLECTION_NAMES) {
    addTable(name, TABLE_DEFINITIONS[name]);
  }

  return tables as TablesValue;
};

const createOverlays = (tables: TablesValue): OverlaysValue => {
  const overlays: Record<string, unknown> = {};
  for (const name of ENGINE_COLLECTION_NAMES) {
    overlays[name] = tables[name].createOverlay();
  }

  return overlays as OverlaysValue;
};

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

  const beginTransaction = (worldTimeMs: number): OpenTransactionValue => {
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
        const id = definition.getId(record);

        if (id === '') {
          throw new Error(`Cannot put a ${table} record without an id`);
        }

        overlays[table].entries.set(id, definition.clone(record));
      },
      worldTimeMs,
    };

    const finish = <TResult>(result: TResult, readLiveMeta: () => LiveMetaValue): TransactionOutcomeValue<TResult> => {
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

    const getChangedIds: OpenTransactionValue['getChangedIds'] = tables =>
      new Map(tables.filter(table => overlays[table].entries.size > 0).map(table => [table, [...overlays[table].entries.keys()]]));

    return { finish, getChangedIds, transaction };
  };

  const transact: IEngineState['transact'] = (worldTimeMs, work, readLiveMeta) => {
    const { finish, transaction } = beginTransaction(worldTimeMs);
    return finish(work(transaction), readLiveMeta);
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
    beginTransaction,
    getChannelSeq,
    getMeta: () => structuredClone(meta),
    prepareCheckpoint,
    read,
    replaceAll: loadSnapshot,
    toSnapshot,
    transact,
  };
};
