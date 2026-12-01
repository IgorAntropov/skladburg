import type {
  MouseEvent,
  ReactElement,
} from 'react';

import {
  useState,
  useSyncExternalStore,
} from 'react';

import {
  useActingContext,
  useDemoControl,
} from '@/shared/api';
import { useI18n } from '@/shared/i18n';
import { Button } from '@/shared/ui';

import {
  armNotificationSound,
  canUseNotificationSound,
} from '../model/notificationSound';
import { systemNotificationCatalog } from '../model/systemNotificationCatalog';
import {
  notificationSoundPreferenceKey,
  readSystemNotificationSince,
  subscribeSystemNotificationPreference,
  writeSystemNotificationPreference,
} from '../model/systemNotificationPreference';
import { SystemNotificationSetting } from './SystemNotificationSetting';

const NotificationSoundSetting = (): ReactElement => {
  const context = useActingContext();
  const { createSectionTranslator } = useI18n();
  const key = notificationSoundPreferenceKey(context);
  const isEnabled = useSyncExternalStore(subscribeSystemNotificationPreference, () => readSystemNotificationSince(key) !== undefined);
  const [failedKey, setFailedKey] = useState<string>();
  const t = createSectionTranslator(systemNotificationCatalog);
  const canChange = key !== undefined && canUseNotificationSound();
  const hasError = canChange && failedKey === key;
  const hint = canChange ? t('notificationSound.hint') : t('notificationSound.unsupported');
  const state = canChange ? (isEnabled ? 'on' : 'off') : 'unsupported';

  const handleClick = (event: MouseEvent<HTMLButtonElement>): void => {
    if (!canChange) {
      return;
    }

    const isSaved = writeSystemNotificationPreference(key, !isEnabled);
    setFailedKey(isSaved ? undefined : key);

    if (isSaved && !isEnabled) {
      armNotificationSound(event.nativeEvent);
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 px-3 py-1.5" data-state={state} data-testid="notification-sound-preference">
      <div className="min-w-0">
        <p className="text-base font-medium">{t('notificationSound.label')}</p>
        <p className="text-sm text-on-panel-muted">{hint}</p>
        {hasError && <p className="text-sm text-on-panel" role="alert">{t('systemNotification.error')}</p>}
      </div>
      {canChange && (
        <Button
          aria-label={isEnabled ? t('notificationSound.disable') : t('notificationSound.enable')}
          className="shrink-0 px-3"
          data-testid="notification-sound-setting"
          onClick={handleClick}
          variant="ghost"
        >
          {isEnabled ? t('systemNotification.disable') : t('systemNotification.enable')}
        </Button>
      )}
    </div>
  );
};

export const NotificationDeliverySettings = (): null | ReactElement => {
  const demoControl = useDemoControl();

  if (demoControl === undefined) {
    return null;
  }

  return (
    <>
      <SystemNotificationSetting />
      <NotificationSoundSetting />
    </>
  );
};
