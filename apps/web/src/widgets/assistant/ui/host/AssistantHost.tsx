import type { ReactElement } from 'react';

import {
  useCallback,
  useEffect,
} from 'react';

import { useAssistantName } from '@/entities/assistant';
import { useAssistantQuietMode } from '@/features/assistant-quiet-mode';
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

export interface AssistantHostProps {
  canCallSupport: boolean;
  isPanelOpen: boolean;
  onOpenCenter: (tab?: ReplicaCenterTabValue) => void;
}

export const AssistantHost = ({ canCallSupport, isPanelOpen, onOpenCenter }: AssistantHostProps): ReactElement => {
  const { createSectionTranslator } = useI18n();
  const assistantName = useAssistantName();
  const { isQuiet } = useAssistantQuietMode();
  const epoch = useSessionEpoch();
  const { isReady: areTextsReady, t } = useAssistantTexts();
  const { load: loadFormatter, state: formatter } = useChunkLoader(loadReplicaFormatter);
  const { current, dispatch } = useReplicaQueue(epoch.count);
  const isReady = areTextsReady && formatter.kind === 'loaded';

  useDigestReplica({ dispatch, epoch, isQuiet, isReady });
  const notifications = usePostedReplicas({ dispatch, epochCount: epoch.count, isQuiet, isReady });
  useErrorReplicas({ canCallSupport, dispatch, isQuiet, isReady });

  const replica = resolveCurrentReplica(current?.replica, notifications);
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
