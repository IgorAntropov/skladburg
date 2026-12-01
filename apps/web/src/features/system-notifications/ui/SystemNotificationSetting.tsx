import type { ReactElement } from 'react';

import {
  useId,
  useState,
  useSyncExternalStore,
} from 'react';

import {
  useActingContext,
  useDemoControl,
  useReadActingContext,
} from '@/shared/api';
import { useI18n } from '@/shared/i18n';
import { Button } from '@/shared/ui';

import { systemNotificationCatalog } from '../model/systemNotificationCatalog';
import {
  readSystemNotificationSince,
  subscribeSystemNotificationPreference,
  systemNotificationPreferenceKey,
  writeSystemNotificationPreference,
} from '../model/systemNotificationPreference';

type SystemNotificationState = 'denied' | 'off' | 'on' | 'unsupported';

const readState = (key: string | undefined): SystemNotificationState => {
  if (key === undefined || !globalThis.isSecureContext || typeof Notification === 'undefined'
    || !('serviceWorker' in navigator) || typeof ServiceWorkerRegistration === 'undefined'
    || !('showNotification' in ServiceWorkerRegistration.prototype)) {
    return 'unsupported';
  }

  if (Notification.permission === 'denied') {
    return 'denied';
  }

  return Notification.permission === 'granted' && readSystemNotificationSince(key) !== undefined ? 'on' : 'off';
};

export const SystemNotificationSetting = (): null | ReactElement => {
  const context = useActingContext();
  const demoControl = useDemoControl();
  const readContext = useReadActingContext();
  const { createSectionTranslator } = useI18n();
  const key = systemNotificationPreferenceKey(context);
  const state = useSyncExternalStore(subscribeSystemNotificationPreference, () => readState(key));
  const labelId = useId();
  const [isPending, setIsPending] = useState(false);
  const [hasError, setHasError] = useState(false);
  const t = createSectionTranslator(systemNotificationCatalog);
  const message = state === 'unsupported'
    ? t('systemNotification.unsupported')
    : state === 'denied' ? t('systemNotification.denied') : t('systemNotification.hint');
  const canChange = state === 'off' || state === 'on';

  const handleClick = async (): Promise<void> => {
    if (key === undefined || !canChange || isPending) {
      return;
    }

    setHasError(false);

    if (state === 'on') {
      setHasError(!writeSystemNotificationPreference(key, false));
      return;
    }

    setIsPending(true);

    try {
      const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();

      if (permission === 'granted' && readContext() === context) {
        setHasError(!writeSystemNotificationPreference(key, true));
      }
    }
    catch {
      setHasError(true);
    }
    finally {
      setIsPending(false);
    }
  };

  const handleButtonClick = (): void => {
    void handleClick();
  };

  if (demoControl === undefined) {
    return null;
  }

  return (
    <div className="flex items-center justify-between gap-2 px-3 py-1.5" data-state={state} data-testid="system-notification-preference">
      <div className="min-w-0">
        <p className="text-base font-medium" id={labelId}>{t('systemNotification.label')}</p>
        <p className="text-sm text-on-panel-muted">{message}</p>
        {hasError && <p className="text-sm text-on-panel" role="alert">{t('systemNotification.error')}</p>}
      </div>
      {canChange && (
        <Button
          aria-describedby={labelId}
          className="shrink-0 px-3"
          data-testid="system-notification-setting"
          onClick={handleButtonClick}
          pending={isPending}
          variant="ghost"
        >
          {state === 'on' ? t('systemNotification.disable') : t('systemNotification.enable')}
        </Button>
      )}
    </div>
  );
};
