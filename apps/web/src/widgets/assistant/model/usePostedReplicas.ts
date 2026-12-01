import type {
  ListNotificationsResponse,
  Notification,
} from '@skladburg/contracts/notification/v1/notification';
import type { UseQueryResult } from '@tanstack/react-query';

import { userChannel } from '@skladburg/contracts/runtime';
import {
  useEffect,
  useRef,
  useState,
} from 'react';

import { useVisibleNotificationsQuery } from '@/features/notification-visibility';
import {
  useActingContext,
  useRealtimeChannel,
} from '@/shared/api';

import type { AwaitedNotificationValue } from '../lib/selectPostedNotifications';
import type { ReplicaQueueInputValue } from './planReplicas';

import { buildNotificationReplica } from '../lib/buildNotificationReplica';
import {
  collectPostedIds,
  selectPostedNotifications,
} from '../lib/selectPostedNotifications';

export interface UsePostedReplicasOptionsValue {
  dispatch: (input: ReplicaQueueInputValue) => void;
  epochCount: number;
  isQuiet: boolean;
  isReady: boolean;
  onPosted?: ((notification: Notification, postedAtMs: number) => void) | undefined;
}

export const usePostedReplicas = (
  { dispatch, epochCount, isQuiet, isReady, onPosted }: UsePostedReplicasOptionsValue,
): UseQueryResult<ListNotificationsResponse> => {
  const realtime = useRealtimeChannel();
  const { userId } = useActingContext();
  const query = useVisibleNotificationsQuery();
  const { data, dataUpdatedAt } = query;
  const [awaiting, setAwaiting] = useState<readonly AwaitedNotificationValue[]>([]);
  const narratedIdsRef = useRef(new Set<string>());
  const lastEpochCountRef = useRef(epochCount);

  useEffect(() => {
    if (userId === undefined) {
      return undefined;
    }

    return realtime.subscribe(userChannel(userId), (batch) => {
      if (batch.kind !== 'events') {
        return;
      }

      const postedIds = collectPostedIds(batch.events);

      if (postedIds.length === 0) {
        return;
      }

      const postedAtMs = Date.now();

      console.log('> usePostedReplicas -> posted:', { count: postedIds.length });
      setAwaiting(current => [...current, ...postedIds.map(id => ({ id, postedAtMs }))]);
    });
  }, [realtime, userId]);

  useEffect(() => {
    if (lastEpochCountRef.current !== epochCount) {
      lastEpochCountRef.current = epochCount;
      narratedIdsRef.current.clear();
      setAwaiting([]);
      return;
    }

    if (!isReady || awaiting.length === 0 || data === undefined) {
      return;
    }

    const { ready, waiting } = selectPostedNotifications({
      awaiting,
      dataUpdatedAtMs: dataUpdatedAt,
      narratedIds: narratedIdsRef.current,
      notifications: data.notifications,
    });

    if (ready.length === 0 && waiting.length === awaiting.length) {
      return;
    }

    for (const notification of ready) {
      if (narratedIdsRef.current.has(notification.id)) {
        continue;
      }

      narratedIdsRef.current.add(notification.id);
      const postedAtMs = awaiting.find(item => item.id === notification.id)?.postedAtMs;

      if (postedAtMs !== undefined) {
        onPosted?.(notification, postedAtMs);
      }
    }

    setAwaiting(waiting);

    if (ready.length > 0) {
      dispatch({ isQuiet, kind: 'enqueue', replicas: ready.map(buildNotificationReplica) });
    }
  }, [awaiting, data, dataUpdatedAt, dispatch, epochCount, isQuiet, isReady, onPosted]);

  return query;
};
