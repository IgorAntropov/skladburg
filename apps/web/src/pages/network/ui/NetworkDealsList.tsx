import type { ReactElement } from 'react';

import { AssistantPortrait } from '@/entities/assistant';
import { useI18n } from '@/shared/i18n';
import { useViewportClass } from '@/shared/lib/viewport';
import { AddressLink } from '@/shared/routing';
import {
  Button,
  EmptyState,
  WidgetStates,
} from '@/shared/ui';

import type { NetworkActivitySelectionValue } from '../model/networkActivitySelection';

import { useNetworkDeals } from '../api/useNetworkDeals';
import { networkActivityCatalog } from '../i18n/networkActivityRu';
import { NetworkDealProgress } from './NetworkDealProgress';
import { NETWORK_ROW_CLASS_NAME } from './networkRowStyles';
import { NetworkSiteListSkeleton } from './NetworkSiteListSkeleton';

export interface NetworkDealsListProps {
  onSelect: (selection: NetworkActivitySelectionValue) => void;
  selectedId: string | undefined;
}

export const NetworkDealsList = ({ onSelect, selectedId }: NetworkDealsListProps): ReactElement => {
  const { createSectionTranslator, t: base } = useI18n();
  const { canView, query } = useNetworkDeals();
  const isInline = useViewportClass() !== 'desktop';
  const t = createSectionTranslator(networkActivityCatalog);
  const empty = <EmptyState media={<AssistantPortrait size="sm" />} text={base('hud.lists.empty.deals')} />;

  const handleRetry = (): void => {
    void query.refetch();
  };

  if (!canView) {
    return empty;
  }

  return (
    <WidgetStates
      data={query.data}
      empty={empty}
      error={query.error}
      isEmpty={deals => deals.length === 0}
      isRetrying={query.isFetching}
      loadingLabel={base('routing.section.loading')}
      onRetry={handleRetry}
      skeleton={<NetworkSiteListSkeleton />}
    >
      {deals => (
        <ul className="flex min-w-0 flex-col gap-2">
          {deals.map((deal) => {
            const isSelected = selectedId === deal.id;

            const handleSelect = (): void => {
              onSelect({ id: deal.id, kind: 'deal' });
            };

            return (
              <li className="min-w-0" data-deal-id={deal.id} data-testid="network-deal-row" key={deal.id}>
                <div className="flex items-start gap-1">
                  <AddressLink
                    className={`${NETWORK_ROW_CLASS_NAME} min-w-0 flex-1`}
                    to={{ kind: 'object', object: { id: deal.id, type: 'deal' } }}
                  >
                    <span className="font-semibold">{t('networkActivity.deal', { number: deal.number })}</span>
                    <span className="text-sm wrap-break-word text-on-panel-muted" translate="no">
                      {deal.lines[0]?.productSnapshot?.name}
                    </span>
                  </AddressLink>
                  <Button
                    aria-label={t('networkActivity.progress.deal')}
                    aria-pressed={isSelected}
                    data-testid="network-deal-select"
                    onClick={handleSelect}
                    variant={isSelected ? 'secondary' : 'ghost'}
                  >
                    {t('networkActivity.progress')}
                  </Button>
                </div>
                {isInline && isSelected && <div className="px-2 pt-2"><NetworkDealProgress deal={deal} /></div>}
              </li>
            );
          })}
        </ul>
      )}
    </WidgetStates>
  );
};
