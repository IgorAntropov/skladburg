import type { IModuleRuntime } from '../moduleRuntime';
import type { requirePromotionConfirmation } from '../wms/expiryPromotionOrder';

import { createDealDraftHandlers } from './dealDraftHandlers';
import { createDealNegotiationHandlers } from './dealNegotiationHandlers';

export const createDealNegotiation = async (
  runtime: IModuleRuntime,
  confirmPromotion: typeof requirePromotionConfirmation | undefined,
): Promise<ReturnType<typeof createDealDraftHandlers> & ReturnType<typeof createDealNegotiationHandlers>> => {
  const [availability, reservation] = runtime.wmsOutboundWarehouseIds === undefined
    ? []
    : await Promise.all([
        import('../wms/outboundAvailability'),
        import('../wms/outboundReservation'),
      ]);
  const availabilityFor = availability?.createOutboundAvailability.bind(undefined, runtime);
  return {
    ...createDealDraftHandlers(runtime, availabilityFor),
    ...createDealNegotiationHandlers(runtime, availabilityFor, reservation?.reserveOutboundStock, confirmPromotion),
  };
};
