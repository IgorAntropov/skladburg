import { createCachedModuleLoader } from '@/shared/lib/module-loader';

export {
  armNotificationSound,
  isNotificationSoundReady,
  playNotificationSound,
} from './model/notificationSound';
export {
  sendNotificationSound,
  sendSystemNotification,
} from './model/sendSystemNotification';
export { systemNotificationCatalog } from './model/systemNotificationCatalog';
export {
  notificationSoundPreferenceKey,
  readSystemNotificationSince,
  subscribeSystemNotificationPreference,
  systemNotificationPreferenceKey,
} from './model/systemNotificationPreference';
export {
  readNotificationIntent,
  readNotificationMessage,
  SYSTEM_NOTIFICATION_PARAMETER,
} from './model/systemNotificationProtocol';

export const loadNotificationDeliverySettings = createCachedModuleLoader(() => import('./ui/NotificationDeliverySettings'));
