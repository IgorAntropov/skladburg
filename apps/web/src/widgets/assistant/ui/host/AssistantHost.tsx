import type { Notification } from '@skladburg/contracts/notification/v1/notification';
import type { ReactElement } from 'react';

import {
  useCallback,
  useEffect,
} from 'react';

import { useAssistantName } from '@/entities/assistant';
import { useAssistantQuietMode } from '@/features/assistant-quiet-mode';
import {
  useActingContext,
  useDemoControl,
  useReadActingContext,
} from '@/shared/api';
import { useI18n } from '@/shared/i18n';
import {
  createCachedModuleLoader,
  useChunkLoader,
} from '@/shared/lib/module-loader';

import type { ReplicaCenterTabValue } from '../../model/replicaTypes';

import { resolveCurrentReplica } from '../../lib/buildNotificationReplica';
import { useAssistantTexts } from '../../model/useAssistantTexts';
import { useDigestReplica } from '../../model/useDigestReplica';
import { useErrorReplicas } from '../../model/useErrorReplicas';
import { usePostedReplicas } from '../../model/usePostedReplicas';
import { useReplicaQueue } from '../../model/useReplicaQueue';
import { useSessionEpoch } from '../../model/useSessionEpoch';
import { ReplicaAnnouncer } from './ReplicaAnnouncer';
import { ReplicaBubble } from './ReplicaBubble';

const loadReplicaFormatter = createCachedModuleLoader(() => import('../../lib/formatReplicaText'));
const loadSystemNotifications = createCachedModuleLoader(() => import('../../model/SystemNotificationRuntime'));

export interface AssistantHostProps {
  canCallSupport: boolean;
  isPanelOpen: boolean;
  onOpenCenter: (tab?: ReplicaCenterTabValue) => void;
}

export const AssistantHost = ({ canCallSupport, isPanelOpen, onOpenCenter }: AssistantHostProps): ReactElement => {
  const { createSectionTranslator, t: baseText } = useI18n();
  const context = useActingContext();
  const readContext = useReadActingContext();
  const demoControl = useDemoControl();
  const assistantName = useAssistantName();
  const { isQuiet } = useAssistantQuietMode();
  const epoch = useSessionEpoch();
  const { isReady: areTextsReady, t } = useAssistantTexts();
  const { load: loadFormatter, state: formatter } = useChunkLoader(loadReplicaFormatter);
  const { load: loadSystemRuntime, state: systemRuntime } = useChunkLoader(loadSystemNotifications);
  const { current, dispatch } = useReplicaQueue(epoch.count);
  const isReady = areTextsReady && formatter.kind === 'loaded';

  const handlePosted = useCallback((notification: Notification, postedAtMs: number): void => {
    if (demoControl === undefined || !('serviceWorker' in navigator) || context.organizationId !== notification.organizationId) {
      return;
    }

    let isReset = false;
    const unsubscribeReset = demoControl.onReset(() => {
      isReset = true;
    });

    const isCurrent = (): boolean => !isReset && readContext() === context;
    void loadSystemNotifications()
      .then(module => module.deliverSystemNotification({
        context,
        createSectionTranslator,
        id: notification.id,
        isCurrent,
        postedAtMs,
        title: baseText('app.productName'),
      }))
      .catch((error: unknown) => {
        console.log('> AssistantHost -> loadSystemNotifications:', { error });
      })
      .finally(unsubscribeReset);
  }, [baseText, context, createSectionTranslator, demoControl, readContext]);

  useDigestReplica({ dispatch, epoch, isQuiet, isReady });
  const { data, refetch } = usePostedReplicas({ dispatch, epochCount: epoch.count, isQuiet, isReady, onPosted: handlePosted });
  useErrorReplicas({ canCallSupport, dispatch, isQuiet, isReady });

  const replica = resolveCurrentReplica(current?.replica, data?.notifications);
  const hiddenReplicaId = replica === undefined ? current?.replica.id : undefined;
  const text = t === undefined || replica === undefined || formatter.kind !== 'loaded'
    ? undefined
    : formatter.module.formatReplicaText(t, createSectionTranslator, replica);
  const announcement = text === undefined || formatter.kind !== 'loaded' ? '' : formatter.module.getReplicaAnnouncement(text);
  const isCritical = replica?.importance === 'critical';
  const assertiveText = isCritical ? announcement : '';
  const politeText = isCritical ? '' : announcement;
  const isBubbleShown = replica !== undefined && t !== undefined && text !== undefined;

  const handleClose = useCallback((): void => {
    dispatch({ kind: 'dismiss' });
  }, [dispatch]);

  const handleHold = useCallback((): void => {
    dispatch({ kind: 'hold' });
  }, [dispatch]);

  const handleRelease = useCallback((): void => {
    dispatch({ kind: 'release' });
  }, [dispatch]);

  const handleOpenCenter = (tab: ReplicaCenterTabValue): void => {
    console.log('> AssistantHost -> handleOpenCenter:', { replicaId: replica?.id, tab });
    dispatch({ kind: 'dismiss' });
    onOpenCenter(tab);
  };

  useEffect(() => {
    loadFormatter();
  }, [loadFormatter]);

  useEffect(() => {
    if (isReady && demoControl !== undefined && 'serviceWorker' in navigator) {
      loadSystemRuntime();
    }
  }, [demoControl, isReady, loadSystemRuntime]);

  useEffect(() => {
    if (formatter.kind !== 'failed') {
      return undefined;
    }
    window.addEventListener('online', loadFormatter);
    window.addEventListener('focus', loadFormatter);
    return () => {
      window.removeEventListener('online', loadFormatter);
      window.removeEventListener('focus', loadFormatter);
    };
  }, [formatter.kind, loadFormatter]);

  useEffect(() => {
    if (hiddenReplicaId !== undefined) {
      dispatch({ id: hiddenReplicaId, kind: 'dismiss' });
    }
  }, [dispatch, hiddenReplicaId]);

  useEffect(() => {
    dispatch({ isSuspended: isPanelOpen, kind: 'suspend' });
  }, [dispatch, isPanelOpen]);

  useEffect(() => {
    dispatch({ isQuiet, kind: 'quiet' });
  }, [dispatch, isQuiet]);

  return (
    <>
      <ReplicaAnnouncer assertiveText={assertiveText} politeText={politeText} />
      {systemRuntime.kind === 'loaded' && (
        <systemRuntime.module.SystemNotificationNavigation onOpenCenter={onOpenCenter} refetch={refetch} />
      )}
      {isBubbleShown && (
        <ReplicaBubble
          assistantName={assistantName}
          key={replica.id}
          onClose={handleClose}
          onHold={handleHold}
          onOpenCenter={handleOpenCenter}
          onRelease={handleRelease}
          replica={replica}
          t={t}
          text={text}
        />
      )}
    </>
  );
};
