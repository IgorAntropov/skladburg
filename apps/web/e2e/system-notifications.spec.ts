import type { Page } from '@playwright/test';

import {
  DEFAULT_PERSONA,
  PERSONAS,
} from './fixtures/demoData.ts';
import {
  expect,
  test,
} from './fixtures/test.ts';
import { createCreateWarehouseRobot } from './robots/create-warehouse-robot.ts';
import { createNavigationRobot } from './robots/navigation-robot.ts';
import { createNotificationRobot } from './robots/notification-robot.ts';
import { createPersonaRobot } from './robots/persona-robot.ts';
import { createPwaRobot } from './robots/pwa-robot.ts';

interface SystemNoticeValue {
  body: string;
  data: unknown;
  tag: string;
  title: string;
}

const readSystemNotices = (page: Page): Promise<SystemNoticeValue[]> => page.evaluate(async () => {
  const registration = await navigator.serviceWorker.ready;
  const notices = await registration.getNotifications();
  return notices.map(({ body, data, tag, title }): SystemNoticeValue => ({ body, data, tag, title }));
});

const sendWorkerCandidate = (page: Page, id: string, isConfirmed: boolean): Promise<number> => page.evaluate(async (candidate) => {
  const { active } = await navigator.serviceWorker.ready;
  if (active === null) {
    throw new Error('The active app service worker is missing');
  }

  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    let confirmations = 0;
    const timeout = setTimeout(() => {
      channel.port1.close();
      reject(new Error('The active app service worker did not handle the replay'));
    }, 5_000);

    channel.port1.onmessage = ({ data }: MessageEvent<unknown>): void => {
      if (data === 'confirm') {
        confirmations++;
        channel.port1.postMessage(candidate.isConfirmed);
      }
      else if (data === 'complete') {
        clearTimeout(timeout);
        channel.port1.close();
        resolve(confirmations);
      }
    };

    active.postMessage({
      body: 'Новое уведомление', id: candidate.id, kind: 'skladburg:notification:post:v1', title: 'Тридок',
    }, [channel.port2]);
  });
}, { id, isConfirmed });

test.use({ channel: 'chromium', serviceWorkers: 'allow' });

test('one warehouse event delivers one private notification across tabs and opens the object', async ({ context, page }) => {
  const navigation = createNavigationRobot(page);
  const warehouse = createCreateWarehouseRobot(page);
  const notifications = createNotificationRobot(page);
  const other = await context.newPage();
  const otherNotifications = createNotificationRobot(other);

  await navigation.openSection('warehouse');
  await context.grantPermissions(['notifications'], { origin: new URL(page.url()).origin });
  await createNavigationRobot(other).openSection('warehouse');
  await createPwaRobot(page, context).waitForPrecache();
  await notifications.expectUnreadCount(1);
  await otherNotifications.expectUnreadCount(1);
  await notifications.open();
  const setting = page.getByTestId('system-notification-setting');
  await expect(page.getByTestId('system-notification-preference')).toHaveAttribute('data-state', 'off');
  await setting.click();
  await expect(page.getByTestId('system-notification-preference')).toHaveAttribute('data-state', 'on');
  expect(await readSystemNotices(page)).toEqual([]);
  await notifications.close();

  await warehouse.openForm();
  await warehouse.fillName();
  await warehouse.selectCity();
  await warehouse.fillAddress();
  await warehouse.submit();
  await warehouse.expectNewWarehouseCount(1);
  await otherNotifications.expectUnreadCount(2);

  await expect.poll(() => readSystemNotices(page)).toMatchObject([{
    body: 'Новое уведомление',
    data: { clientId: expect.any(String), id: expect.any(String) },
    tag: expect.stringMatching(/^skladburg:notification:[0-9a-f-]{36}$/u),
    title: 'Тридок',
  }]);

  const worker = context.serviceWorkers().find(candidate => new URL(candidate.url()).pathname.endsWith('/sw.js'));
  if (worker === undefined) {
    throw new Error('The active app service worker is missing');
  }

  const id = await worker.evaluate(async () => {
    const registration = Reflect.get(globalThis, 'registration') as ServiceWorkerRegistration;
    const [notification] = await registration.getNotifications();

    if (notification === undefined) {
      throw new Error('The system notification is missing');
    }

    const response: unknown = notification.data;
    if (typeof response !== 'object' || response === null || !('id' in response) || typeof response.id !== 'string') {
      throw new Error('The system notification has no ID');
    }

    const tasks: Promise<unknown>[] = [];
    globalThis.dispatchEvent(Object.assign(new Event('notificationclick'), {
      notification,
      waitUntil: (task: Promise<unknown>): void => {
        tasks.push(task);
      },
    }));
    await Promise.all(tasks);
    return response.id;
  });

  await expect.poll(() => [page, other].map(tab => new URL(tab.url()).hash).filter(hash => /^#\/sites\/[0-9a-f-]{36}$/u.test(hash)))
    .toHaveLength(1);
  expect(await readSystemNotices(page)).toEqual([]);

  const devTools = await context.newCDPSession(page);
  await devTools.send('ServiceWorker.enable');
  await devTools.send('ServiceWorker.stopAllWorkers');
  expect(await sendWorkerCandidate(page, id, true)).toBe(0);
  expect(await readSystemNotices(page)).toEqual([]);
  await devTools.detach();

  await createPersonaRobot(other).selectPersona(PERSONAS.freshStorekeeper);
  await createPersonaRobot(other).expectCurrentPersona(PERSONAS.freshStorekeeper);
  await other.goto(`./?systemNotification=${encodeURIComponent(id)}`);
  await otherNotifications.expectOpen();
  await expect.poll(() => new URL(other.url()).hash).toBe('#/warehouse');
  expect(new URL(other.url()).search).toBe('');
  await createPersonaRobot(other).expectCurrentPersona(PERSONAS.freshStorekeeper);
  await otherNotifications.close();
  await createPersonaRobot(other).selectPersona(DEFAULT_PERSONA);
  await otherNotifications.open();
  await expect(other.getByTestId('system-notification-preference')).toHaveAttribute('data-state', 'on');
  await other.getByTestId('system-notification-setting').click();
  await expect(other.getByTestId('system-notification-preference')).toHaveAttribute('data-state', 'off');

  await other.goto(`./?systemNotification=${encodeURIComponent(id)}`);
  await expect.poll(() => new URL(other.url()).hash).toMatch(/^#\/sites\/[0-9a-f-]{36}$/u);
  expect(new URL(other.url()).search).toBe('');

  const pendingId = crypto.randomUUID();
  expect(await sendWorkerCandidate(page, pendingId, false)).toBe(1);
  expect(await readSystemNotices(page)).toEqual([]);
  expect(await sendWorkerCandidate(other, pendingId, true)).toBe(1);
  await expect.poll(() => readSystemNotices(page)).toMatchObject([{ tag: `skladburg:notification:${pendingId}` }]);
});

test('asks permission only after the explicit gesture and leaves the preference off after a denial', async ({ page }) => {
  await page.setViewportSize({ height: 740, width: 360 });
  await page.addInitScript(() => {
    let permission: NotificationPermission = 'default';
    Object.defineProperty(Notification, 'permission', { get: () => permission });
    Notification.requestPermission = (): Promise<NotificationPermission> => {
      permission = 'denied';
      return Promise.resolve(permission);
    };
  });

  await createNavigationRobot(page).openSection('warehouse');
  await createNotificationRobot(page).open();
  const preference = page.getByTestId('system-notification-preference');
  await expect(preference).toHaveAttribute('data-state', 'off');
  expect(await page.evaluate(() => Notification.permission)).toBe('default');
  await page.getByTestId('system-notification-setting').click();
  await expect(preference).toHaveAttribute('data-state', 'denied');
  expect(await readSystemNotices(page)).toEqual([]);
});
