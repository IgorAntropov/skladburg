import type { Notification } from '@skladburg/contracts/notification/v1/notification';
import type { ReactElement } from 'react';

import type { NotificationCenterTabValue } from '../../lib/notificationCenterTabs';
import type { NotificationTranslate } from './formatNotificationMessage';

import { NotificationRow } from './NotificationRow';

interface NotificationRowsProps {
  notifications: readonly Notification[];
  onLinkClick: () => void;
  onTabRequest: ((tab: NotificationCenterTabValue) => void) | undefined;
  t: NotificationTranslate;
}

export const NotificationRows = ({ notifications, onLinkClick, onTabRequest, t }: NotificationRowsProps): ReactElement => (
  <ul>
    {notifications.map(notification => (
      <NotificationRow key={notification.id} notification={notification} onLinkClick={onLinkClick} onTabRequest={onTabRequest} t={t} />
    ))}
  </ul>
);
