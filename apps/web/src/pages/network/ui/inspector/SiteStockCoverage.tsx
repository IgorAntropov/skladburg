import type { ReactElement } from 'react';

import { use } from 'react';
import { createPortal } from 'react-dom';

import type { NetworkMapSiteValue } from '@/entities/network';

import { useI18n } from '@/shared/i18n';

import { useNetworkSiteCoverage } from '../../api/useNetworkSiteCoverage';
import { stockCoverageMessages } from '../../i18n/stockCoverageRu';
import { formatStockCoverageDays } from '../../lib/formatStockCoverageDays';
import { StockCoverageOverlayContext } from '../../model/stockCoverageOverlayContext';
import { InspectorProperty } from './InspectorProperty';

export const SiteStockCoverage = ({ site }: { site: NetworkMapSiteValue }): null | ReactElement => {
  const { createSectionTranslator, locale } = useI18n();
  const overlay = use(StockCoverageOverlayContext);
  const forecast = useNetworkSiteCoverage(site);
  const hundredths = forecast?.coverageDaysHundredths;
  if (forecast === undefined || hundredths === undefined) {
    return null;
  }

  const t = createSectionTranslator(stockCoverageMessages);
  const days = formatStockCoverageDays(locale, hundredths);
  return (
    <>
      <dl data-testid="network-inspector-stock-coverage" data-value={String(hundredths)}>
        <InspectorProperty label={t('networkStockCoverage.label')}>
          <span translate="no">{forecast.productName}</span>
          {' · '}
          <strong className="font-semibold tabular-nums">{days}</strong>
        </InspectorProperty>
      </dl>
      {overlay !== null && createPortal(
        <div
          aria-hidden
          className="max-w-full rounded-control border border-line bg-panel-solid px-3 py-2 text-center text-sm text-on-panel"
          data-testid="network-map-stock-coverage"
          data-value={String(hundredths)}
        >
          <p className="font-semibold tabular-nums">{t('networkStockCoverage.map', { days, site: site.label })}</p>
          <p className="wrap-anywhere text-on-panel-muted" translate="no">{forecast.productName}</p>
        </div>,
        overlay,
      )}
    </>
  );
};
