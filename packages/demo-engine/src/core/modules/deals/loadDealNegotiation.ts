import type { ServiceImpl } from '@connectrpc/connect';

import {
  DealService,
  DealSource,
} from '@skladburg/contracts/deal/v1/deal';

import type { IModuleRuntime } from '../moduleRuntime';

import { readVisibleDeal } from './dealAccess';

type DealNegotiationValue = Pick<ServiceImpl<typeof DealService>,
  'acceptCounterOffer' | 'confirmDeal' | 'counterDeal' | 'createDealDraft' | 'submitDeal' | 'updateDealDraft'>;

export const loadDealNegotiation = (runtime: IModuleRuntime): DealNegotiationValue => {
  const loadHandlers = async (isPromotion = false): Promise<DealNegotiationValue> => {
    const [negotiation, promotion] = await Promise.all([
      import('./dealNegotiation'), isPromotion ? import('../wms/expiryPromotionOrder') : undefined,
    ]);
    return negotiation.createDealNegotiation(runtime, promotion?.requirePromotionConfirmation);
  };

  return {
    acceptCounterOffer: async (request, context) => (await loadHandlers()).acceptCounterOffer(request, context),
    confirmDeal: async (request, context) => {
      const caller = runtime.guard.guardPermissionCall(runtime.read, DealService.method.confirmDeal, request, context.requestHeader);
      const isPromotion = readVisibleDeal(runtime.read, runtime.errors, request.dealId, caller).source === DealSource.PROMOTION;
      return (await loadHandlers(isPromotion)).confirmDeal(request, context);
    },
    counterDeal: async (request, context) => (await loadHandlers()).counterDeal(request, context),
    createDealDraft: async (request, context) => (await loadHandlers()).createDealDraft(request, context),
    submitDeal: async (request, context) => (await loadHandlers()).submitDeal(request, context),
    updateDealDraft: async (request, context) => (await loadHandlers()).updateDealDraft(request, context),
  };
};
