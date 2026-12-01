import type { ReactElement } from 'react';

import { useEffect } from 'react';

import { QuietModeSwitch } from '@/features/assistant-quiet-mode';
import { useVisibleNotificationsQuery } from '@/features/notification-visibility';
import { loadNotificationDeliverySettings } from '@/features/system-notifications';
import { useI18n } from '@/shared/i18n';
import {
  createCachedModuleLoader,
  useChunkLoader,
} from '@/shared/lib/module-loader';
import { WidgetStates } from '@/shared/ui';

import type { NotificationCenterTabValue } from '../../lib/notificationCenterTabs';
import type { NotificationTranslate } from './formatNotificationMessage';

import { NotificationEmpty } from './NotificationEmpty';
import { NotificationListSkeleton } from './NotificationListSkeleton';
import {
  NotificationPanelLoadError,
  NotificationPanelLoading,
} from './NotificationPanelFallback';
import { NotificationPanelHeader } from './NotificationPanelHeader';

interface NotificationPanelBodyProps {
  isTitleShown: boolean;
  onLinkClick: () => void;
  onTabRequest?: ((tab: NotificationCenterTabValue) => void) | undefined;
  t: NotificationTranslate;
}

const SCROLL_AREA_CLASS_NAME = 'scroll-shadow-y min-h-0 overflow-y-auto overscroll-contain has-[[role=alert]]:p-4';
const loadRows = createCachedModuleLoader(() => import('./NotificationRows'));

export const NotificationPanelBody = ({ isTitleShown, onLinkClick, onTabRequest, t }: NotificationPanelBodyProps): ReactElement => {
  const { t: baseText } = useI18n();
  const { data, error, isError, isRefetching, refetch } = useVisibleNotificationsQuery();
  const { load, state } = useChunkLoader(loadRows);
  const { load: loadSettings, state: settings } = useChunkLoader(loadNotificationDeliverySettings);

  const isRetrying = isRefetching && isError;
  const hasNotifications = data !== undefined && data.notifications.length > 0;
  const unreadCount = data?.unreadCount ?? 0;

  const handleRetryClick = (): void => {
    console.log('> NotificationPanelBody -> handleRetryClick:', {});
    void refetch();
  };

  useEffect(() => {
    if (hasNotifications) {
      load();
    }
  }, [hasNotifications, load]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  return (
    <>
      <NotificationPanelHeader isTitleShown={isTitleShown} t={t} unreadCount={unreadCount} />
      <div className={SCROLL_AREA_CLASS_NAME}>
        <WidgetStates
          data={data}
          empty={<NotificationEmpty t={t} />}
          error={error}
          isEmpty={response => response.notifications.length === 0}
          isRetrying={isRetrying}
          loadingLabel={t('notification.panel.loading')}
          onRetry={handleRetryClick}
          skeleton={<NotificationListSkeleton />}
        >
          {({ notifications }) => {
            if (state.kind === 'loaded') {
              return (
                <state.module.NotificationRows notifications={notifications} onLinkClick={onLinkClick} onTabRequest={onTabRequest} t={t} />
              );
            }
            return state.kind === 'failed'
              ? <NotificationPanelLoadError message={baseText('hud.notifications.loadError')} onRetry={load} />
              : <NotificationPanelLoading label={t('notification.panel.loading')} />;
          }}
        </WidgetStates>
      </div>
      <div className="max-h-[45dvh] shrink-0 overflow-y-auto overscroll-contain border-t border-line p-1">
        {settings.kind === 'loaded' && <settings.module.NotificationDeliverySettings />}
        {settings.kind === 'failed' && (
          <NotificationPanelLoadError message={baseText('hud.notifications.loadError')} onRetry={loadSettings} />
        )}
        <QuietModeSwitch hint={t('notification.panel.quietMode.hint')} label={t('notification.panel.quietMode')} />
      </div>
    </>
  );
};
