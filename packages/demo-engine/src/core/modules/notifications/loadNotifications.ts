import type { ServiceImpl } from '@connectrpc/connect';
import type { NotificationService } from '@skladburg/contracts/notification/v1/notification';

import type { IModuleRuntime } from '../moduleRuntime';

export const createDeferredNotificationService = (runtime: IModuleRuntime): ServiceImpl<typeof NotificationService> => {
  let service: ServiceImpl<typeof NotificationService> | undefined;
  const loadService = async (): Promise<ServiceImpl<typeof NotificationService>> =>
    service ??= (await import('./notificationService')).createNotificationService(runtime);

  return {
    getDigest: async (request, context) => (await loadService()).getDigest(request, context),
    listNotifications: async (request, context) => (await loadService()).listNotifications(request, context),
    markAllNotificationsRead: async (request, context) => (await loadService()).markAllNotificationsRead(request, context),
    markNotificationsRead: async (request, context) => (await loadService()).markNotificationsRead(request, context),
  };
};
