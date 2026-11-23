import { useEffect } from 'react';

import { useVisibleNotificationsQuery } from '@/features/notification-visibility';

import { useReportUnreadCount } from '../../lib/unreadCountSink';

export const UnreadCountReporterBody = (): null => {
  const { data } = useVisibleNotificationsQuery();
  const reportUnreadCount = useReportUnreadCount();
  const unreadCount = data?.unreadCount ?? 0;

  useEffect(() => {
    reportUnreadCount(unreadCount);
  }, [reportUnreadCount, unreadCount]);

  useEffect(() => {
    return (): void => {
      reportUnreadCount(0);
    };
  }, [reportUnreadCount]);

  return null;
};
