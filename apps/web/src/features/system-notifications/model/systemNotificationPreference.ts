import type { ActingContextValue } from '@/shared/api';

const CHANGE_EVENT = 'skladburg:system-notification:preference';

const preferenceKey = ({ organizationId, userId }: ActingContextValue, channel: string): string | undefined => {
  return organizationId === undefined || userId === undefined
    ? undefined
    : `skladburg.${channel}.${organizationId}.${userId}`;
};

export const systemNotificationPreferenceKey = (context: ActingContextValue): string | undefined => {
  return preferenceKey(context, 'system-notifications');
};

export const notificationSoundPreferenceKey = (context: ActingContextValue): string | undefined => {
  return preferenceKey(context, 'notification-sound');
};

export const readSystemNotificationSince = (key: string | undefined): number | undefined => {
  try {
    const raw = key === undefined ? null : window.localStorage.getItem(key);
    const since = Number(raw);
    return Number.isSafeInteger(since) && since > 0 ? since : undefined;
  }
  catch {
    return undefined;
  }
};

export const writeSystemNotificationPreference = (key: string, isEnabled: boolean): boolean => {
  try {
    if (isEnabled) {
      window.localStorage.setItem(key, String(Date.now()));
    }
    else {
      window.localStorage.removeItem(key);
    }

    window.dispatchEvent(new Event(CHANGE_EVENT));
    return true;
  }
  catch {
    return false;
  }
};

export const subscribeSystemNotificationPreference = (listener: () => void): (() => void) => {
  const eventNames = [CHANGE_EVENT, 'storage', 'focus'];

  for (const eventName of eventNames) {
    window.addEventListener(eventName, listener);
  }

  document.addEventListener('visibilitychange', listener);

  return () => {
    for (const eventName of eventNames) {
      window.removeEventListener(eventName, listener);
    }

    document.removeEventListener('visibilitychange', listener);
  };
};
