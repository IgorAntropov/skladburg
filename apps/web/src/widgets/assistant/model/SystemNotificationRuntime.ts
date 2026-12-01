import type { ListNotificationsResponse } from '@skladburg/contracts/notification/v1/notification';
import type { UseQueryResult } from '@tanstack/react-query';

import {
  useEffect,
  useEffectEvent,
} from 'react';

import type { ActingContextValue } from '@/shared/api';
import type { I18nSnapshotValue } from '@/shared/i18n';

import { resolveNotificationLinks } from '@/entities/notification';
import {
  readNotificationIntent,
  readNotificationMessage,
  readSystemNotificationSince,
  sendSystemNotification,
  SYSTEM_NOTIFICATION_PARAMETER,
  systemNotificationCatalog,
  systemNotificationPreferenceKey,
} from '@/features/system-notifications';
import {
  useDemoControl,
  useReadActingContext,
} from '@/shared/api';
import {
  removeDocumentSearchParam,
  useNavigate,
} from '@/shared/routing';

import type { ReplicaCenterTabValue } from './replicaTypes';

interface DeliveryOptionsValue {
  context: ActingContextValue;
  createSectionTranslator: I18nSnapshotValue['createSectionTranslator'];
  id: string;
  isCurrent: () => boolean;
  postedAtMs: number;
  title: string;
}

export const deliverSystemNotification = ({
  context, createSectionTranslator, id, isCurrent, postedAtMs, title,
}: DeliveryOptionsValue): Promise<void> => {
  const key = systemNotificationPreferenceKey(context);
  const t = createSectionTranslator(systemNotificationCatalog);

  const isEligible = (): boolean => {
    const since = readSystemNotificationSince(key);
    return isCurrent() && since !== undefined && since < postedAtMs;
  };

  return sendSystemNotification({ body: t('systemNotification.body'), id, isEligible, title });
};

interface SystemNotificationNavigationProps {
  onOpenCenter: (tab?: ReplicaCenterTabValue) => void;
  refetch: UseQueryResult<ListNotificationsResponse>['refetch'];
}

export const SystemNotificationNavigation = ({ onOpenCenter, refetch }: SystemNotificationNavigationProps): null => {
  const navigate = useNavigate();
  const readContext = useReadActingContext();
  const demoControl = useDemoControl();
  const openCenter = useEffectEvent(onOpenCenter);

  useEffect(() => {
    if (demoControl === undefined || !('serviceWorker' in navigator)) {
      return undefined;
    }

    let isCancelled = false;
    let request = 0;
    const unsubscribeReset = demoControl.onReset(() => {
      request++;
    });

    const handleOpen = async (id: string, isFromAddress: boolean): Promise<void> => {
      const context = readContext();
      const currentRequest = ++request;
      const result = await refetch();

      if (isCancelled || currentRequest !== request || readContext() !== context) {
        return;
      }

      if (isFromAddress) {
        removeDocumentSearchParam(window, SYSTEM_NOTIFICATION_PARAMETER);
      }

      const notification = result.isSuccess
        ? result.data.notifications.find(candidate => candidate.id === id && candidate.organizationId === context.organizationId)
        : undefined;
      const link = notification === undefined ? undefined : resolveNotificationLinks(notification.links, notification.params)[0];

      if (link !== undefined) {
        navigate(link.address, { isFocusRequested: link.isFocusRequested, isReplace: isFromAddress });
        return;
      }

      openCenter(notification?.params.case === 'supportReply' ? 'help' : 'notifications');
    };

    const handleMessage = (event: MessageEvent<unknown>): void => {
      const source = event.source;
      const isAppWorker = typeof ServiceWorker !== 'undefined' && source instanceof ServiceWorker
        && source.scriptURL === new URL(`${import.meta.env.BASE_URL}sw.js`, window.location.origin).href;
      const id = isAppWorker ? readNotificationMessage(event.data) : undefined;

      if (id !== undefined) {
        void handleOpen(id, false);
      }
    };

    navigator.serviceWorker.addEventListener('message', handleMessage);

    const intentId = readNotificationIntent(new URL(window.location.href).searchParams.get(SYSTEM_NOTIFICATION_PARAMETER));
    if (intentId !== undefined) {
      void handleOpen(intentId, true);
    }

    return () => {
      isCancelled = true;
      unsubscribeReset();
      navigator.serviceWorker.removeEventListener('message', handleMessage);
    };
  }, [demoControl, navigate, readContext, refetch]);

  return null;
};
