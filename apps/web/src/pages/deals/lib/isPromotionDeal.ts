import type { Deal } from '@skladburg/contracts/deal/v1/deal';

import { DealSourceSchema } from '@skladburg/contracts/deal/v1/deal';

const promotionSource = DealSourceSchema.values.find(value => value.name === 'DEAL_SOURCE_PROMOTION')?.number;

export const isPromotionDeal = (deal: Pick<Deal, 'source'>): boolean => deal.source === promotionSource;
