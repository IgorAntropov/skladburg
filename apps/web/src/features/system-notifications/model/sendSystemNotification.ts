import {
  readNotificationIntent,
  SYSTEM_NOTIFICATION_POST,
} from './systemNotificationProtocol';

interface SendSystemNotificationOptionsValue {
  body: string;
  id: string;
  isEligible: () => boolean;
  title: string;
}

const hasPermission = (): boolean => typeof Notification !== 'undefined' && Notification.permission === 'granted';
const DELIVERY_TIMEOUT_MS = 6_000;

export const sendSystemNotification = async ({ body, id, isEligible, title }: SendSystemNotificationOptionsValue): Promise<void> => {
  if (!isEligible() || !hasPermission() || readNotificationIntent(id) === undefined) {
    return;
  }

  try {
    const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL) : undefined;

    const active = registration?.active;
    if (active === undefined || active === null || !isEligible() || !hasPermission()) {
      return;
    }

    await new Promise<void>((resolve) => {
      const { port1, port2 } = new MessageChannel();
      const handleComplete = (): void => {
        clearTimeout(timeout);
        port1.close();
        resolve();
      };
      const timeout = setTimeout(handleComplete, DELIVERY_TIMEOUT_MS);

      port1.onmessage = ({ data }: MessageEvent<unknown>): void => {
        if (data === 'confirm') {
          port1.postMessage(isEligible() && hasPermission());
        }
        else if (data === 'complete') {
          handleComplete();
        }
      };

      try {
        active.postMessage({ body, id, kind: SYSTEM_NOTIFICATION_POST, title }, [port2]);
      }
      catch (error) {
        console.log('> sendSystemNotification -> handOff:', { error });
        port2.close();
        handleComplete();
      }
    });
  }
  catch (error) {
    console.log('> sendSystemNotification -> postMessage:', { error });
  }
};
