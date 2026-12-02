import type {
  ReactElement,
  ReactNode,
} from 'react';

import {
  useCallback,
  useState,
} from 'react';

import type { ActingContextValue } from '@/shared/api';
import type { ObjectRefValue } from '@/shared/routing';
import type { TabsItemValue } from '@/shared/ui';

import { useI18n } from '@/shared/i18n';
import { createCachedModuleLoader } from '@/shared/lib/module-loader';
import { useViewportClass } from '@/shared/lib/viewport';
import { Skeleton } from '@/shared/ui';
import {
  HudLayout,
  useInspectorFocus,
} from '@/widgets/hud-layout';
import { SceneCameraControls } from '@/widgets/scene-viewport';

import type { NetworkActivitySelectionValue } from '../model/networkActivitySelection';

import { useNetworkMapModel } from '../api/useNetworkMapModel';
import { useNetworkTrips } from '../api/useNetworkTrips';
import { EMPTY_NETWORK_MAP_MODEL } from '../model/emptyNetworkMapModel';
import { DEFAULT_ORGANIZATION_DIRECTORY_FILTER } from '../model/organizationDirectoryFilter';
import { StockCoverageOverlayContext } from '../model/stockCoverageOverlayContext';
import { useOrganizationDirectoryTable } from '../model/useOrganizationDirectoryTable';
import { loadOrganizationDirectoryPanel } from './loadOrganizationDirectoryPanel';
import { NetworkChunkSlot } from './NetworkChunkSlot';
import { NetworkCompaniesTab } from './NetworkCompaniesTab';
import { NetworkInspector } from './NetworkInspector';
import { NetworkSceneViewport } from './NetworkSceneViewport';
import { NetworkSitesTab } from './NetworkSitesTab';
import { NetworkTripsTab } from './NetworkTripsTab';
import { OrganizationDirectoryPanelSkeleton } from './OrganizationDirectoryPanelSkeleton';

interface NetworkPageProps {
  focus: ObjectRefValue | undefined;
}

interface ScopedNetworkActivityValue extends NetworkActivitySelectionValue {
  context: ActingContextValue;
}

const SITES_TAB_ID = 'warehouses';
const loadNetworkActivity = createCachedModuleLoader(() => import('./NetworkActivity'));

type NetworkActivityModuleValue = typeof import('./NetworkActivity');

export const NetworkPage = ({ focus }: NetworkPageProps): ReactElement => {
  const { t } = useI18n();
  const viewportClass = useViewportClass();
  const inspectorFocus = useInspectorFocus('network', focus);
  const modelState = useNetworkMapModel();
  const tripState = useNetworkTrips();
  const { context } = tripState;
  const trips = tripState.canView ? tripState.query.data : undefined;
  const [activity, setActivity] = useState<ScopedNetworkActivityValue | undefined>(undefined);
  const [listTabsResetKey, setListTabsResetKey] = useState(0);
  const [coverageOverlay, setCoverageOverlay] = useState<HTMLDivElement | null>(null);
  const [directoryFilter, setDirectoryFilter] = useState(DEFAULT_ORGANIZATION_DIRECTORY_FILTER);
  const directoryTable = useOrganizationDirectoryTable();
  const selection = activity?.context === context ? activity : undefined;

  const handleWorldSiteSelect = useCallback((): void => {
    console.log('> NetworkPage -> handleWorldSiteSelect:');
    setListTabsResetKey(current => current + 1);
  }, []);

  const handleActivitySelect = (next: NetworkActivitySelectionValue): void => {
    setActivity(selection?.id === next.id && selection.kind === next.kind ? undefined : { ...next, context });
  };

  const isModelPending = modelState.data === undefined && modelState.error === null;
  const panel = directoryTable.isOpen
    ? (
        <NetworkChunkSlot
          isPending={isModelPending}
          loader={loadOrganizationDirectoryPanel}
          loadingLabel={t('organization.directory.loading')}
          skeleton={<OrganizationDirectoryPanelSkeleton />}
        >
          {({ OrganizationDirectoryPanel }) => (
            <OrganizationDirectoryPanel
              filter={directoryFilter}
              focus={focus}
              onClose={directoryTable.close}
              onFilterChange={setDirectoryFilter}
              panelId={directoryTable.panelId}
              state={modelState}
            />
          )}
        </NetworkChunkSlot>
      )
    : undefined;

  const sceneData = modelState.data ?? (modelState.error === null ? undefined : EMPTY_NETWORK_MAP_MODEL);
  const renderActivity = (render: (module: NetworkActivityModuleValue) => ReactNode): ReactElement => (
    <NetworkChunkSlot loader={loadNetworkActivity} skeleton={<Skeleton className="h-24" />}>
      {render}
    </NetworkChunkSlot>
  );

  const listTabs: readonly TabsItemValue[] = [
    {
      content: renderActivity(({ NetworkDealsList }) => (
        <NetworkDealsList onSelect={handleActivitySelect} selectedId={selection?.kind === 'deal' ? selection.id : undefined} />
      )),
      id: 'deals',
      label: t('hud.lists.deals'),
    },
    {
      content: (
        <NetworkTripsTab
          model={modelState.data}
          onSelect={handleActivitySelect}
          selectedId={selection?.kind === 'trip' ? selection.id : undefined}
          state={tripState}
        />
      ),
      count: trips?.rows.length,
      id: 'trips',
      label: t('hud.lists.trips'),
    },
    {
      content: <NetworkSitesTab focus={focus} state={modelState} />,
      count: modelState.data?.sites.length,
      id: SITES_TAB_ID,
      label: t('hud.lists.warehouses'),
    },
    {
      content: (
        <NetworkCompaniesTab
          filter={directoryFilter}
          focus={focus}
          onFilterChange={setDirectoryFilter}
          state={modelState}
          table={directoryTable}
        />
      ),
      id: 'companies',
      label: t('hud.lists.companies'),
    },
  ];

  return (
    <div className="contents [&_[role=tab]]:shrink-0" data-testid="page-network">
      <h1 className="sr-only">{t('section.network.title')}</h1>
      <HudLayout
        {...inspectorFocus}
        canCollapsePanels
        defaultListTabId={SITES_TAB_ID}
        inspector={focus === undefined
          ? undefined
          : (
              <StockCoverageOverlayContext value={coverageOverlay}>
                <NetworkInspector focus={focus} onClose={inspectorFocus.onInspectorClose} state={modelState} />
              </StockCoverageOverlayContext>
            )}
        kpi={renderActivity(({ NetworkActivityKpis }) => <NetworkActivityKpis trips={tripState} />)}
        listTabs={listTabs}
        listTabsResetKey={listTabsResetKey}
        panel={panel}
        scene={(
          <NetworkSceneViewport
            focus={focus}
            label={t('section.network.placeholder')}
            onWorldSiteSelect={handleWorldSiteSelect}
            sceneData={sceneData}
            tripActors={trips?.scene}
          />
        )}
        sceneControls={(
          <div className="flex max-w-full flex-col items-center">
            <div className="pointer-events-none mb-2 max-w-full empty:hidden" ref={setCoverageOverlay} />
            <SceneCameraControls />
          </div>
        )}
        tracker={viewportClass !== 'desktop' || selection === undefined
          ? undefined
          : renderActivity(({ NetworkSelectedActivity }) => (
              <NetworkSelectedActivity onSelect={handleActivitySelect} selection={selection} trips={tripState} />
            ))}
      />
    </div>
  );
};
