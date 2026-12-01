import type { ActingContextValue } from '@/shared/api';

const CHANGE_EVENT = 'skladburg:system-notification:preference';

export const systemNotificationPreferenceKey = ({ organizationId, userId }: ActingContextValue): string | undefined => {
  return organizationId === undefined || userId === undefined
    ? undefined
    : `skladburg.system-notifications.${organizationId}.${userId}`;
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
