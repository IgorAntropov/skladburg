import {
  NOTIFICATION_SOUND_POST,
  readNotificationIntent,
  SYSTEM_NOTIFICATION_POST,
} from './systemNotificationProtocol';

type NotificationDeliveryValue
  = | { body: string; id: string; kind: typeof SYSTEM_NOTIFICATION_POST; title: string }
    | { id: string; kind: typeof NOTIFICATION_SOUND_POST };

interface SendNotificationSoundOptionsValue {
  id: string;
  isEligible: () => boolean;
  play: () => boolean;
}

interface SendSystemNotificationOptionsValue {
  body: string;
  id: string;
  isEligible: () => boolean;
  title: string;
}

const hasPermission = (): boolean => typeof Notification !== 'undefined' && Notification.permission === 'granted';
const DELIVERY_TIMEOUT_MS = 6_000;

const sendNotificationDelivery = async (
  message: NotificationDeliveryValue,
  isEligible: () => boolean,
  play?: (() => boolean),
): Promise<void> => {
  if (!isEligible() || readNotificationIntent(message.id) === undefined) {
    return;
  }

  try {
    const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL) : undefined;

    const active = registration?.active;
    if (active === undefined || active === null || !isEligible()) {
      return;
    }

    await new Promise<void>((resolve) => {
      const { port1, port2 } = new MessageChannel();
      let isConfirmed = false;
      let hasPlayed: boolean | undefined;
      const handleComplete = (): void => {
        clearTimeout(timeout);
        port1.close();
        resolve();
      };
      const timeout = setTimeout(handleComplete, DELIVERY_TIMEOUT_MS);

      port1.onmessage = ({ data }: MessageEvent<unknown>): void => {
        if (data === 'confirm') {
          isConfirmed = isEligible();
          port1.postMessage(isConfirmed);
        }
        else if (data === 'play' && play !== undefined) {
          hasPlayed ??= isConfirmed && isEligible() && play();
          port1.postMessage(hasPlayed);
        }
        else if (data === 'complete') {
          handleComplete();
        }
      };

      try {
        active.postMessage(message, [port2]);
      }
      catch (error) {
        console.log('> sendNotificationDelivery -> handOff:', { error });
        port2.close();
        handleComplete();
      }
    });
  }
  catch (error) {
    console.log('> sendNotificationDelivery -> postMessage:', { error });
  }
};

export const sendSystemNotification = ({ body, id, isEligible, title }: SendSystemNotificationOptionsValue): Promise<void> => {
  return sendNotificationDelivery({ body, id, kind: SYSTEM_NOTIFICATION_POST, title }, () => isEligible() && hasPermission());
};

export const sendNotificationSound = ({ id, isEligible, play }: SendNotificationSoundOptionsValue): Promise<void> => {
  return sendNotificationDelivery({ id, kind: NOTIFICATION_SOUND_POST }, isEligible, play);
};
