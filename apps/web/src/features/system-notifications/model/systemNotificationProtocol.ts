export const NOTIFICATION_SOUND_POST = 'skladburg:notification:sound:v1';
export const SYSTEM_NOTIFICATION_PARAMETER = 'systemNotification';
export const SYSTEM_NOTIFICATION_POST = 'skladburg:notification:post:v1';
const SYSTEM_NOTIFICATION_OPEN = 'skladburg:notification:open:v1';
const NOTIFICATION_ID_PATTERN = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/iu;

export const readNotificationIntent = (id: unknown): string | undefined => {
  return typeof id === 'string' && NOTIFICATION_ID_PATTERN.test(id) ? id : undefined;
};

export const readNotificationMessage = (data: unknown): string | undefined => {
  if (typeof data !== 'object' || data === null || !('kind' in data) || data.kind !== SYSTEM_NOTIFICATION_OPEN || !('id' in data)) {
    return undefined;
  }

  return readNotificationIntent(data.id);
};
