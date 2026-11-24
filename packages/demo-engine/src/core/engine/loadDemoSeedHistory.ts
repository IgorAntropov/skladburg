import type { EngineSnapshotValue } from '../ports/index';
import type { createEngineWithTasks } from './createEngine';
import type { CreateEngineOptionsValue } from './engineTypes';

import { WAREHOUSE_YARD_MORNING } from '../../protocol/demoScenario';
import { createDeferredPaymentTask } from '../modules/payments/loadPayments';
import { SeedLoadError } from './SeedLoadError';

export const loadDemoSeedHistory = async (
  snapshot: EngineSnapshotValue,
  { demoScenario, isDemoWarehouseEnabled }: Pick<CreateEngineOptionsValue, 'demoScenario' | 'isDemoWarehouseEnabled'>,
  createReplayEngine: typeof createEngineWithTasks,
): Promise<EngineSnapshotValue> => {
  try {
    const isMorningYard = demoScenario === WAREHOUSE_YARD_MORNING;
    const isOrdinaryWarehouseDemo = !isMorningYard && isDemoWarehouseEnabled === true;
    const [{ addSeedDealHistory }, receiving, morning, promotion] = await Promise.all([
      import('../seed/seedDealHistory'),
      isOrdinaryWarehouseDemo ? import('../seed/seedReceivingExamples') : undefined,
      isMorningYard ? import('../seed/seedMorningYard') : undefined,
      isOrdinaryWarehouseDemo ? import('../seed/seedExpiryPromotionHistory') : undefined,
    ]);
    const examples = morning?.createMorningYardExamples(snapshot) ?? receiving?.createSeedReceivingExamples(snapshot);
    const world = examples?.snapshot ?? snapshot;
    const preparedWorld = promotion?.addSeedExpiryPromotionCustomer(world) ?? world;
    const historyRoutes = promotion === undefined
      ? examples?.routes
      : [...(examples?.routes ?? []), promotion.EXPIRY_PROMOTION_HISTORY_ROUTE];
    const replayed = await addSeedDealHistory(preparedWorld, (storage, realTime, wmsInboundManifests) =>
      createReplayEngine({
        epoch: 'seed',
        realTime,
        storage,
        wmsInboundManifests,
        wmsInboundWarehouseIds: examples?.routes.map(route => route.customer.warehouseId),
      }, morning?.createMorningYardReplayTasks ?? (runtime => [createDeferredPaymentTask(runtime)])), historyRoutes);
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
