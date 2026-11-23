import type { FileRegistry } from '@bufbuild/protobuf';

import { base64Decode } from '@bufbuild/protobuf/wire';
import { timestampMs } from '@bufbuild/protobuf/wkt';
import { createContextValues } from '@connectrpc/connect';
import { DealStatus } from '@skladburg/contracts/deal/v1/deal';
import { SafeDealPaymentStatus } from '@skladburg/contracts/payment/v1/payment';
import {
  COMPRESSED_VALIDATION_IMAGE_BASE64,
  createValidationContractRegistry,
} from '@skladburg/contracts/registry';
import { parseChannel } from '@skladburg/contracts/runtime';

import type { EngineSubscriptionValue } from '../events/index';
import type { IModuleRuntime } from '../modules/index';
import type {
  EngineMetaValue,
  EngineSnapshotValue,
  IClock,
  IRealTimeSource,
} from '../ports/index';
import type { DemoPersonaListItemValue } from '../protocol';
import type { SchedulerTaskValue } from '../scheduler/index';
import type {
  CreateEngineOptionsValue,
  IDemoEngine,
} from './engineTypes';

import { WAREHOUSE_YARD_MORNING } from '../../protocol/demoScenario';
import { createCallGuard } from '../access/index';
import { engineTabIdKey } from '../context/engineRequestContext';
import { createDomainErrors } from '../errors/index';
import {
  createEventBus,
  createSubscriptionAccess,
} from '../events/index';
import { createIdempotencyGuard } from '../idempotency/index';
import { createDealDeadlines } from '../modules/deals/dealDeadlines';
import {
  createDeferredDocumentService,
  loadDocuments,
} from '../modules/documents/loadDocuments';
import { createDeferredImportService } from '../modules/import/loadImport';
import {
  createAccessService,
  createCatalogService,
  createCatalogShowcaseService,
  createClockService,
  createDealService,
  createNetworkService,
  createNotificationService,
  createNotifier,
  createOrganizationRequisitesService,
  createOrganizationService,
  createOrganizationShowcaseService,
  createSupportAccessService,
  createSupportTicketService,
  createUserProfileService,
} from '../modules/index';
import { createDemoPaymentProvider } from '../modules/payments/demoPaymentProvider';
import { loadExchangePayments } from '../modules/payments/loadExchangePayments';
import {
  createDeferredPaymentService,
  createDeferredPaymentTask,
  loadPayments,
} from '../modules/payments/loadPayments';
import {
  createRandom,
  createScaledClock,
} from '../ports/index';
import { deferEngineHandler } from '../router/deferEngineHandler';
import {
  createEngineHandler,
  createSupportAuditInterceptor,
} from '../router/index';
import { createDeferredFleetService } from '../router/loadFleetService';
import {
  createEngineTasks,
  createScheduler,
} from '../scheduler/index';
import {
  type EngineSeedValue,
  SEED_VERSION,
} from '../seed/seedConfig';
import { SEED_WAREHOUSE_STAFF } from '../seed/seedWarehouseStaff';
import { SEED_WAREHOUSE_STAFF_SCHEDULES } from '../seed/seedWarehouseStaffSchedules';
import {
  SEED_WMS_INBOUND_WAREHOUSE_ID,
  SEED_WMS_OUTBOUND_WAREHOUSE_ID,
  SEED_WMS_RECEIVING_EXAMPLES_WAREHOUSE_ID,
} from '../seed/seedWarehouseWorkspaceConfig';
import { WAREHOUSE_SENSOR_SITE } from '../seed/warehouseSensorConfig';
import {
  createEngineState,
  ENGINE_SCHEMA_VERSION,
  isCurrentSnapshot,
  type IStateReader,
  type LiveMetaValue,
} from '../state/index';
import { createRequestValidator } from '../validation/index';
import { createCommandQueue } from './commandQueue';
import {
  createCheckpointRunner,
  createCommandRunner,
} from './commandRunner';
import { createWarehouseEquipmentRefresh } from './refreshWarehouseEquipment';
import { createWarehouseSensorAlertRefresh } from './refreshWarehouseSensorAlerts';
import { createWarehouseStaffShiftRefresh } from './refreshWarehouseStaffShifts';
import { SeedLoadError } from './SeedLoadError';
import { createSwitchableRandom } from './switchableRandom';

let contractRegistry: FileRegistry | undefined;

const getEngineContractRegistry = async (): Promise<FileRegistry> => {
  if (contractRegistry === undefined) {
    const compressed = new ReadableStream<Uint8Array<ArrayBuffer>>({
      start: (controller) => {
        controller.enqueue(base64Decode(COMPRESSED_VALIDATION_IMAGE_BASE64));
        controller.close();
      },
    });
    const stream = compressed.pipeThrough(new DecompressionStream('deflate'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    contractRegistry = createValidationContractRegistry(bytes);
  }
  return contractRegistry;
};

const createClockFromMeta = (meta: EngineMetaValue, realTime: IRealTimeSource): IClock =>
  createScaledClock({ initial: { timeScale: meta.timeScale, worldTimeMs: meta.worldTimeMs }, realTime });

const compareIds = (current: string, prev: string): number => {
  if (current === prev) {
    return 0;
  }

  return current < prev ? -1 : 1;
};

const ROLE_NAME_SEPARATOR = ', ';
const ROLE_NAME_LOCALE = 'ru';

const readRoleName = (reader: IStateReader, organizationId: string, userId: string): string => {
  const names = new Set<string>();

  for (const membership of reader.listBy('memberships', 'userId', userId)) {
    if (membership.organizationId === organizationId) {
      for (const assignment of membership.roleAssignments) {
        const role = reader.get('roles', assignment.roleId);

        if (role !== undefined) {
          names.add(role.name);
        }
      }
    }
  }

  return [...names].sort((current, prev) => current.localeCompare(prev, ROLE_NAME_LOCALE)).join(ROLE_NAME_SEPARATOR);
};

const loadSeedSnapshot = async (seed: EngineSeedValue | undefined): Promise<EngineSnapshotValue> => {
  const { createSeedSnapshotWithTopology } = await import('../seed/seedSnapshotWithTopology').catch((error: unknown) => {
    throw new SeedLoadError(error);
  });

  return createSeedSnapshotWithTopology(seed);
};

const MIN_MIGRATABLE_SCHEMA_VERSION = 15;

const prepareDemoWarehouse = async (
  options: CreateEngineOptionsValue,
  snapshot: EngineSnapshotValue,
  isNewWorld: boolean,
): Promise<EngineSnapshotValue> => {
  if (options.isDemoWarehouseEnabled !== true) {
    return snapshot;
  }
  const receiving = snapshot.collections.warehouseTopologies.has(SEED_WMS_RECEIVING_EXAMPLES_WAREHOUSE_ID)
    ? await import('../seed/seedReceivingDocks')
    : undefined;
  const prepared = receiving?.prepareSeedReceivingDocks(snapshot) ?? snapshot;
  if (prepared.collections.warehouseTopologies.has(SEED_WMS_OUTBOUND_WAREHOUSE_ID)) {
    return prepared;
  }

  const { seedWarehouseWorkspace } = await import('../seed/seedWarehouseWorkspace');
  return seedWarehouseWorkspace(prepared, isNewWorld);
};

const selectOutboundWarehouses = async (
  options: CreateEngineOptionsValue,
  snapshot: EngineSnapshotValue,
): Promise<ReadonlySet<string> | undefined> => {
  if (options.wmsOutboundWarehouseIds !== undefined) {
    return new Set(options.wmsOutboundWarehouseIds);
  }
  if (options.isDemoWarehouseEnabled === true && snapshot.collections.stockMovements.size > 0
    && snapshot.collections.warehouseTopologies.has(SEED_WMS_OUTBOUND_WAREHOUSE_ID)) {
    const { hasSeedWarehouseStock } = await import('../seed/readSeedWarehouseStock');
    if (hasSeedWarehouseStock(snapshot)) {
      return new Set([SEED_WMS_OUTBOUND_WAREHOUSE_ID]);
    }
  }

  return undefined;
};

const loadOrSeedSnapshot = async (
  options: CreateEngineOptionsValue,
  loadSeed: typeof loadSeedSnapshot,
): Promise<EngineSnapshotValue> => {
  const stored = await options.storage.load();

  if (stored?.meta.seedVersion === SEED_VERSION && Number.isInteger(stored.schemaVersion)
    && stored.schemaVersion >= MIN_MIGRATABLE_SCHEMA_VERSION && stored.schemaVersion < ENGINE_SCHEMA_VERSION) {
    try {
      const { migrateStoredSnapshot } = await import('./migrateStoredSnapshot');
      const snapshot = await prepareDemoWarehouse(options, await migrateStoredSnapshot(stored, options.demoScenario), false);
      await options.storage.replaceAll(snapshot);

      return snapshot;
    }
    catch (error) {
      throw new SeedLoadError(error, 'The saved world migration failed');
    }
  }

  if (isCurrentSnapshot(stored, SEED_VERSION)) {
    try {
      const prepared = await prepareDemoWarehouse(options, stored, false);
      if (prepared !== stored) {
        await options.storage.replaceAll(prepared);
      }
      return prepared;
    }
    catch (error) {
      throw new SeedLoadError(error, 'The demo warehouse could not be prepared');
    }
  }

  const seeded = await prepareDemoWarehouse(options, await loadSeed(options.seed), true);
  await options.storage.replaceAll(seeded);

  return seeded;
};

export const createEngineWithTasks = async (
  options: CreateEngineOptionsValue,
  createTasks: (runtime: IModuleRuntime) => readonly SchedulerTaskValue[],
  loadSeed = loadSeedSnapshot,
): Promise<IDemoEngine> => {
  const { realTime, storage } = options;
  const snapshot = await loadOrSeedSnapshot(options, loadSeed);
  let epoch = options.epoch;
  let clock = createClockFromMeta(snapshot.meta, realTime);
  const random = createSwitchableRandom(createRandom(snapshot.meta.randomState));
  const traceRandom = createSwitchableRandom(createRandom(snapshot.meta.traceRandomState));
  const state = createEngineState(snapshot);
  const errors = createDomainErrors(traceRandom);
  const bus = createEventBus({ getEpoch: () => epoch });
  const readLiveMeta = (): LiveMetaValue => ({
    randomState: random.getState(),
    schedulerDueAtMs: scheduler.readDueAtMs(),
    timeScale: clock.getScale(),
    traceRandomState: traceRandom.getState(),
  });
  const readWorldTimeMs = (): number => clock.now();
  const command = createCommandRunner({
    bus,
    errors,
    readLiveMeta,
    readWorldTimeMs,
    state,
    storage,
  });
  const runCheckpoint = createCheckpointRunner({
    errors,
    readLiveMeta,
    readWorldTimeMs,
    state,
    storage,
  });
  const validator = createRequestValidator(errors, await getEngineContractRegistry());
  const wmsInboundWarehouseIds = options.wmsInboundWarehouseIds
    ?? (options.isDemoWarehouseEnabled === true ? [SEED_WMS_INBOUND_WAREHOUSE_ID] : undefined);
  const wmsOutboundWarehouseIds = await selectOutboundWarehouses(options, snapshot).catch((error: unknown) => {
    throw new SeedLoadError(error, 'The demo warehouse could not be checked');
  });
  const [outbound, inbound] = await Promise.all([
    options.isDemoWarehouseEnabled === true || wmsOutboundWarehouseIds !== undefined || snapshot.collections.warehouseOutbound.size > 0
      ? import('../modules/wms/outboundRecords')
      : undefined,
    wmsInboundWarehouseIds !== undefined || snapshot.collections.warehouseInbound.size > 0
      ? import('../modules/wms/inboundRecords')
      : undefined,
  ]);
  const runtime: IModuleRuntime = {
    command,
    errors,
    generateLayoutSessionId: options.generateLayoutSessionId ?? (() => {
      throw errors.internal();
    }),
    getRealTimeMs: () => Math.floor(realTime.now()),
    getWorldTimeMs: readWorldTimeMs,
    guard: createCallGuard({
      errors,
      getWorldTimeMs: readWorldTimeMs,
      validator,
    }),
    hasInboundProduct: inbound?.hasInboundProduct,
    idempotency: createIdempotencyGuard(errors),
    notifier: createNotifier({ outbox: bus.outbox, random }),
    openInboundTask: inbound?.openInboundTask,
    openOutboundTask: outbound?.openOutboundTask,
    outbox: bus.outbox,
    paymentProvider: createDemoPaymentProvider(random),
    random,
    read: state.read,
    refreshInboundDockSchedules: inbound?.createDockScheduleRefresh(readWorldTimeMs()),
    wmsInboundManifests: options.wmsInboundManifests,
    wmsInboundWarehouseIds: wmsInboundWarehouseIds === undefined ? undefined : new Set(wmsInboundWarehouseIds),
    wmsManualInboundWarehouseIds: options.wmsInboundWarehouseIds === undefined ? undefined : new Set(options.wmsInboundWarehouseIds),
    wmsOutboundWarehouseIds,
    wmsStaff: SEED_WAREHOUSE_STAFF,
    wmsStaffSchedules: SEED_WAREHOUSE_STAFF_SCHEDULES,
  };
  const supportAudit = createSupportAuditInterceptor(runtime);
  const handler = createEngineHandler({
    accessService: createAccessService(runtime),
    catalogService: createCatalogService(runtime),
    catalogShowcaseService: createCatalogShowcaseService(runtime),
    clockService: createClockService(runtime, () => clock.getSnapshot()),
    dealService: createDealService(runtime),
    documentService: createDeferredDocumentService(runtime),
    errors,
    fleetService: createDeferredFleetService(runtime),
    importService: createDeferredImportService(runtime, validator),
    networkService: createNetworkService(runtime),
    notificationService: createNotificationService(runtime),
    organizationRequisitesService: createOrganizationRequisitesService(runtime),
    organizationService: createOrganizationService(runtime),
    organizationShowcaseService: createOrganizationShowcaseService(runtime),
    paymentService: createDeferredPaymentService(runtime),
    supportAccessService: createSupportAccessService(runtime),
    supportAudit,
    supportTicketService: createSupportTicketService(runtime),
    userProfileService: createUserProfileService(runtime),
  });
  const scheduler = createScheduler({
    command,
    getWorldTimeMs: readWorldTimeMs,
    initialDueAtMs: snapshot.meta.schedulerDueAtMs,
  });
  const subscriptionAccess = createSubscriptionAccess(errors);
  const queue = createCommandQueue();

  for (const task of createTasks(runtime)) {
    scheduler.register(task);
  }

  const legacyDeals = state.read.list('deals').filter(
    deal => deal.status === DealStatus.LOGISTICS_CHOSEN && state.read.listBy('documents', 'dealId', deal.id).length === 0,
  );
  if (legacyDeals.length > 0) {
    const { restoreDealDocuments } = await loadDocuments();
    await restoreDealDocuments(runtime, legacyDeals);
  }

  const legacyAwaitingPayment = state.read.list('deals').filter(
    deal => deal.status === DealStatus.AWAITING_PAYMENT && deal.deadlines?.paymentDueAt === undefined,
  );
  if (legacyAwaitingPayment.length > 0) {
    await command((transaction) => {
      for (const deal of legacyAwaitingPayment) {
        const signedAt = deal.updatedAt === undefined ? transaction.worldTimeMs : timestampMs(deal.updatedAt);
        const deadlines = createDealDeadlines(runtime, transaction, deal, 'payment', signedAt);
        if (deadlines.paymentDueAt !== undefined) {
          transaction.put('deals', { ...deal, deadlines });
        }
      }
    });
  }

  const activePayments = state.read.list('payments').filter(record => record.bankDueAt !== undefined
    || record.payment?.status === SafeDealPaymentStatus.HELD
    || (record.transportSettlement !== undefined && record.payment?.status === SafeDealPaymentStatus.BLOCKED));
  if (activePayments.length > 0) {
    const hasActiveExchangePayment = activePayments.some(record => record.transportSettlement !== undefined);
    try {
      await Promise.all([loadPayments(), hasActiveExchangePayment ? loadExchangePayments() : undefined]);
    }
    catch (error) {
      throw new SeedLoadError(error, 'The saved payment could not be resumed');
    }
  }

  const logisticsHandler = deferEngineHandler(async () =>
    (await import('../modules/logistics/index')).createLogisticsHandler(runtime, supportAudit));
  const replenishmentPolicyHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/replenishmentPolicyService')).createReplenishmentPolicyHandler(runtime, supportAudit));
  const replenishmentProposalHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/replenishmentProposalService')).createReplenishmentProposalHandler(runtime, supportAudit));
  const tripDocumentsHandler = deferEngineHandler(async () =>
    (await import('../modules/logistics/tripDocumentsService')).createTripDocumentsHandler(runtime, supportAudit));
  const warehouseEquipmentHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/warehouseEquipmentService')).createWarehouseEquipmentHandler(runtime, supportAudit));
  const warehouseExpiryPromotionHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/expiryPromotionService')).createWarehouseExpiryPromotionHandler(runtime, supportAudit));
  const warehousePickingHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/warehousePickingService')).createWarehousePickingHandler(runtime, supportAudit));
  const warehouseReceivingHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/warehouseReceivingService')).createWarehouseReceivingHandler(runtime, supportAudit));
  const warehouseReceivingLayoutHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/warehouseReceivingLayoutService')).createWarehouseReceivingLayoutHandler(runtime, supportAudit));
  const warehouseSensorHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/warehouseSensorService')).createWarehouseSensorHandler(runtime, supportAudit));
  const warehouseStaffProfileHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/warehouseStaffProfileService')).createWarehouseStaffProfileHandler(runtime, supportAudit));
  const warehouseStaffPresenceHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/warehouseStaffPresenceService')).createWarehouseStaffPresenceHandler(runtime, supportAudit));
  const warehouseStockForecastHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/warehouseStockForecastService')).createWarehouseStockForecastHandler(runtime, supportAudit));
  const warehouseStockHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/warehouseStockService')).createWarehouseStockHandler(runtime, supportAudit));
  const warehouseLayoutSessionHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/warehouseLayoutSessionHandlers')).createWarehouseLayoutSessionHandler(runtime, supportAudit));
  const warehouseTopologyHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/warehouseTopologyService')).createWarehouseTopologyHandler(runtime, supportAudit));
  const yardQueuePolicyHandler = deferEngineHandler(async () =>
    (await import('../modules/wms/yardQueuePolicyService')).createYardQueuePolicyHandler(runtime, supportAudit));
  const handle: IDemoEngine['handle'] = (request, tabId) => queue.enqueue(() => {
    const { pathname } = new URL(request.url);

    if (pathname.startsWith('/wms.v1.ReplenishmentPolicyService/')) {
      return replenishmentPolicyHandler(request);
    }

    if (pathname.startsWith('/wms.v1.ReplenishmentProposalService/')) {
      return replenishmentProposalHandler(request);
    }

    if (pathname.startsWith('/wms.v1.WarehouseEquipmentService/')) {
      return warehouseEquipmentHandler(request);
    }

    if (pathname.startsWith('/wms.v1.WarehouseExpiryPromotionService/')) {
      return warehouseExpiryPromotionHandler(request);
    }

    if (pathname.startsWith('/wms.v1.WarehousePickingService/')) {
      return warehousePickingHandler(request);
    }

    if (pathname.startsWith('/wms.v1.WarehouseReceivingService/')) {
      return warehouseReceivingHandler(request);
    }

    if (pathname.startsWith('/wms.v1.WarehouseReceivingLayoutService/')) {
      return warehouseReceivingLayoutHandler(request);
    }

    if (pathname.startsWith('/wms.v1.WarehouseSensorService/')) {
      return warehouseSensorHandler(request);
    }

    if (pathname.startsWith('/wms.v1.WarehouseStaffProfileService/')) {
      return warehouseStaffProfileHandler(request);
    }

    if (pathname.startsWith('/wms.v1.WarehouseStaffPresenceService/')) {
      return warehouseStaffPresenceHandler(request);
    }

    if (pathname.startsWith('/wms.v1.WarehouseStockForecastService/')) {
      return warehouseStockForecastHandler(request);
    }

    if (pathname.startsWith('/wms.v1.WarehouseStockService/')) {
      return warehouseStockHandler(request);
    }

    if (pathname.startsWith('/wms.v1.YardQueuePolicyService/')) {
      return yardQueuePolicyHandler(request);
    }

    if (pathname.startsWith('/wms.v1.')) {
      const context = tabId === undefined ? undefined : createContextValues().set(engineTabIdKey, tabId);

      const service = pathname.startsWith('/wms.v1.WarehouseLayoutSessionService/')
        ? warehouseLayoutSessionHandler
        : warehouseTopologyHandler;

      return service(request, context);
    }

    if (pathname.startsWith('/logistics.v1.TripDocumentsService/')) {
      return tripDocumentsHandler(request);
    }

    return pathname.startsWith('/logistics.v1.LogisticsService/') ? logisticsHandler(request) : handler(request);
  });

  let refreshStaffShifts = createWarehouseStaffShiftRefresh(runtime);
  let refreshEquipment = createWarehouseEquipmentRefresh(runtime, snapshot.collections.warehouseEquipment.size > 0);
  const sensorRefresh = (world: EngineSnapshotValue): (() => Promise<void>) =>
    createWarehouseSensorAlertRefresh(runtime, world.collections.warehouseTopologies.has(WAREHOUSE_SENSOR_SITE.warehouseId));
  let refreshSensorAlerts = sensorRefresh(snapshot);
  try {
    await refreshSensorAlerts();
  }
  catch (cause) {
    throw new SeedLoadError(cause, 'The saved warehouse sensor state could not be resumed');
  }

  const tick = (): Promise<void> => queue.enqueue(async () => {
    try {
      await refreshStaffShifts();
      await refreshEquipment();
      await refreshSensorAlerts();
    }
    finally {
      await scheduler.tick();
    }
  });

  const checkpoint = (): Promise<void> => queue.enqueue(runCheckpoint);

  const reset = (nextEpoch: string): Promise<void> => queue.enqueue(async () => {
    const seeded = await prepareDemoWarehouse(options, await loadSeed(options.seed), true);
    const outboundWarehouseIds = await selectOutboundWarehouses(options, seeded);
    await storage.replaceAll(seeded);
    state.replaceAll(seeded);
    runtime.wmsOutboundWarehouseIds = outboundWarehouseIds;
    clock = createClockFromMeta(seeded.meta, realTime);
    refreshStaffShifts = createWarehouseStaffShiftRefresh(runtime);
    refreshEquipment = createWarehouseEquipmentRefresh(runtime, seeded.collections.warehouseEquipment.size > 0);
    random.replace(createRandom(seeded.meta.randomState));
    traceRandom.replace(createRandom(seeded.meta.traceRandomState));
    epoch = nextEpoch;
    scheduler.restart();
    refreshSensorAlerts = sensorRefresh(seeded);
  });

  const listPersonas = (): readonly DemoPersonaListItemValue[] => {
    const items: DemoPersonaListItemValue[] = [];

    for (const persona of state.read.list('personas')) {
      const organization = state.read.get('organizations', persona.organizationId);
      const user = state.read.get('users', persona.userId);

      if (organization !== undefined && user !== undefined) {
        items.push({
          group: persona.group,
          id: persona.id,
          kind: persona.kind,
          organizationId: persona.organizationId,
          organizationName: organization.name,
          roleName: readRoleName(state.read, persona.organizationId, persona.userId),
          ...(user.avatarUrl === '' ? {} : { userAvatarUrl: user.avatarUrl }),
          userDisplayName: user.displayName,
          userId: persona.userId,
        });
      }
    }

    return items.sort((current, prev) => compareIds(current.id, prev.id));
  };

  const subscribe: IDemoEngine['subscribe'] = (channel, headers, listener): EngineSubscriptionValue => {
    const detail = subscriptionAccess.check(state.read, channel, headers);
    if (detail !== undefined) {
      return { detail, kind: 'denied' };
    }
    const position = { epoch, kind: 'subscribed', seq: state.getChannelSeq(channel) } as const;
    if (parseChannel(channel)?.kind !== 'sensors') {
      return { ...position, unsubscribe: bus.subscribe(channel, listener) };
    }
    const subscriberHeaders = new Headers(headers);
    const checkDeliveryAccess = (): ReturnType<typeof subscriptionAccess.check> =>
      subscriptionAccess.check(state.read, channel, subscriberHeaders);
    const unsubscribe = bus.subscribe(channel, (events) => {
      if (checkDeliveryAccess() === undefined) {
        listener(events);
      }
    });
    return { ...position, checkDeliveryAccess, unsubscribe };
  };

  return {
    checkpoint,
    epoch: () => epoch,
    getClockSnapshot: () => clock.getSnapshot(),
    handle,
    listPersonas,
    reset,
    subscribe,
    tick,
  };
};

const loadDemoSeedSnapshot = async (
  seed: EngineSeedValue | undefined,
  { demoScenario, isDemoWarehouseEnabled }: Pick<CreateEngineOptionsValue, 'demoScenario' | 'isDemoWarehouseEnabled'>,
): Promise<EngineSnapshotValue> => {
  const snapshot = await loadSeedSnapshot(seed);

  if (seed !== undefined) {
    return snapshot;
  }

  try {
    const isMorningYard = demoScenario === WAREHOUSE_YARD_MORNING;
    const [{ addSeedDealHistory }, receiving, morning] = await Promise.all([
      import('../seed/seedDealHistory'),
      !isMorningYard && isDemoWarehouseEnabled === true ? import('../seed/seedReceivingExamples') : undefined,
      isMorningYard ? import('../seed/seedMorningYard') : undefined,
    ]);
    const examples = morning?.createMorningYardExamples(snapshot) ?? receiving?.createSeedReceivingExamples(snapshot);

    const replayed = await addSeedDealHistory(examples?.snapshot ?? snapshot, (storage, realTime, wmsInboundManifests) =>
      createEngineWithTasks({
        epoch: 'seed',
        realTime,
        storage,
        wmsInboundManifests,
        wmsInboundWarehouseIds: examples?.routes.map(route => route.customer.warehouseId),
      }, morning?.createMorningYardReplayTasks ?? (runtime => [createDeferredPaymentTask(runtime)])), examples?.routes);
    if (morning !== undefined) {
      return morning.parkMorningYardVisits(replayed);
    }
    if (isDemoWarehouseEnabled === true) {
      const { seedWarehouseStockForecast } = await import('../seed/seedWarehouseStockForecast');
      return seedWarehouseStockForecast(replayed);
    }
    return replayed;
  }
  catch (error) {
    throw new SeedLoadError(error);
  }
};

export const createEngine = (options: CreateEngineOptionsValue): Promise<IDemoEngine> =>
  createEngineWithTasks(options, createEngineTasks, seed => loadDemoSeedSnapshot(seed, options));
