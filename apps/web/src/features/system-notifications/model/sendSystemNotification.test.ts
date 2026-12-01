import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  sendNotificationSound,
  sendSystemNotification,
} from './sendSystemNotification';

const NOTIFICATION_ID = 'f0000032-0000-4000-8000-000000000000';

describe('sendSystemNotification', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('only hands the neutral message and ID to the active worker', async () => {
    const postMessage = vi.fn((_message: unknown, ports: readonly MessagePort[]): void => {
      ports[0]?.postMessage('complete');
      ports[0]?.close();
    });
    const getRegistration = vi.fn(() => Promise.resolve({ active: { postMessage } }));
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration } });
    vi.stubGlobal('Notification', { permission: 'granted' });

    await sendSystemNotification({
      body: 'New notification', id: NOTIFICATION_ID, isEligible: () => true, title: 'Tridok',
    });

    expect(postMessage).toHaveBeenCalledExactlyOnceWith({
      body: 'New notification', id: NOTIFICATION_ID, kind: 'skladburg:notification:post:v1', title: 'Tridok',
    }, [expect.any(MessagePort)]);
  });

  it('checks the persona and consent again after an asynchronous worker lookup', async () => {
    let isEligible = true;
    const postMessage = vi.fn();
    const getRegistration = vi.fn(() => {
      isEligible = false;
      return Promise.resolve({ active: { postMessage } });
    });
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration } });
    vi.stubGlobal('Notification', { permission: 'granted' });

    await sendSystemNotification({
      body: 'New notification', id: NOTIFICATION_ID, isEligible: () => isEligible, title: 'Tridok',
    });

    expect(getRegistration).toHaveBeenCalledOnce();
    expect(postMessage).not.toHaveBeenCalled();
  });

  it('refuses a delayed confirmation after switching persona', async () => {
    let isEligible = true;
    const receiveConfirmation = vi.fn();
    const postMessage = vi.fn((_message: unknown, ports: readonly MessagePort[]): void => {
      const [port] = ports;
      if (port === undefined) {
        return;
      }

      port.onmessage = ({ data }: MessageEvent<unknown>): void => {
        receiveConfirmation(data);
        port.postMessage('complete');
        port.close();
      };

      isEligible = false;
      port.postMessage('confirm');
    });
    const getRegistration = vi.fn(() => Promise.resolve({ active: { postMessage } }));
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration } });
    vi.stubGlobal('Notification', { permission: 'granted' });

    await sendSystemNotification({
      body: 'New notification', id: NOTIFICATION_ID, isEligible: () => isEligible, title: 'Tridok',
    });

    expect(receiveConfirmation).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('only plays at the worker command and works without system notification permission', async () => {
    const play = vi.fn(() => true);
    const replies: unknown[] = [];
    const postMessage = vi.fn((_message: unknown, ports: readonly MessagePort[]): void => {
      const [port] = ports;
      if (port === undefined) {
        return;
      }

      port.onmessage = ({ data }: MessageEvent<unknown>): void => {
        replies.push(data);
        if (replies.length === 1) {
          expect(play).not.toHaveBeenCalled();
          port.postMessage('play');
        }
        else if (replies.length === 2) {
          port.postMessage('play');
        }
        else {
          port.postMessage('complete');
          port.close();
        }
      };
      port.postMessage('confirm');
    });
    const getRegistration = vi.fn(() => Promise.resolve({ active: { postMessage } }));
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration } });
    vi.stubGlobal('Notification', { permission: 'denied' });

    await sendNotificationSound({ id: NOTIFICATION_ID, isEligible: () => true, play });

    expect(play).toHaveBeenCalledOnce();
    expect(replies).toEqual([true, true, true]);
    expect(postMessage).toHaveBeenCalledExactlyOnceWith(
      { id: NOTIFICATION_ID, kind: 'skladburg:notification:sound:v1' },
      [expect.any(MessagePort)],
    );
  });

  it('responds with a refusal when the persona changes between confirmation and playback', async () => {
    let isEligible = true;
    const play = vi.fn(() => true);
    const replies: unknown[] = [];
    const postMessage = vi.fn((_message: unknown, ports: readonly MessagePort[]): void => {
      const [port] = ports;
      if (port === undefined) {
        return;
      }

      port.onmessage = ({ data }: MessageEvent<unknown>): void => {
        replies.push(data);
        if (replies.length === 1) {
          isEligible = false;
          port.postMessage('play');
        }
        else {
          port.postMessage('complete');
          port.close();
        }
      };
      port.postMessage('confirm');
    });
    const getRegistration = vi.fn(() => Promise.resolve({ active: { postMessage } }));
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration } });

    await sendNotificationSound({ id: NOTIFICATION_ID, isEligible: () => isEligible, play });

    expect(replies).toEqual([true, false]);
    expect(play).not.toHaveBeenCalled();
  });
});
