import type { Deal } from '@skladburg/contracts/deal/v1/deal';
import type { ReactElement } from 'react';

import { DealStatus } from '@skladburg/contracts/deal/v1/deal';

import { DealTrackerSlot } from '@/entities/deal';
import { useI18n } from '@/shared/i18n';
import { TextLink } from '@/shared/ui';

import { networkActivityCatalog } from '../i18n/networkActivityRu';

interface NetworkDealProgressProps {
  deal: Deal;
}

export const NetworkDealProgress = ({ deal }: NetworkDealProgressProps): ReactElement => {
  const { createSectionTranslator } = useI18n();
  const t = createSectionTranslator(networkActivityCatalog);
  const stopLabel = deal.status === DealStatus.CANCELLED ? 'networkActivity.status.dealCancelled' : 'networkActivity.status.dealRejected';
  const isStopped = deal.status === DealStatus.CANCELLED || deal.status === DealStatus.REJECTED;

  return (
    <div className="space-y-2" data-testid="network-deal-progress">
      <h2 className="text-base font-semibold">{t('networkActivity.deal', { number: deal.number })}</h2>
      {isStopped && <p className="text-sm">{t(stopLabel)}</p>}
      <DealTrackerSlot deal={deal} receipt={undefined} />
      <TextLink size="sm" to={{ kind: 'object', object: { id: deal.id, type: 'deal' } }}>{t('networkActivity.details.deal')}</TextLink>
    </div>
  );
};
