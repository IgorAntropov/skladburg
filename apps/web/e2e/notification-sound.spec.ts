import type { Page } from '@playwright/test';

import { PERSONAS } from './fixtures/demoData.ts';
import {
  expect,
  test,
} from './fixtures/test.ts';
import { createStoreSystemThemeScript } from './fixtures/themePreference.ts';
import { createCreateWarehouseRobot } from './robots/create-warehouse-robot.ts';
import { createNavigationRobot } from './robots/navigation-robot.ts';
import { createNotificationRobot } from './robots/notification-robot.ts';
import { createPersonaRobot } from './robots/persona-robot.ts';
import { createPwaRobot } from './robots/pwa-robot.ts';
import { createTopBarRobot } from './robots/top-bar-robot.ts';

const watchAudio = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const start: unknown = Reflect.get(AudioBufferSourceNode.prototype, 'start');
    if (typeof start !== 'function') {
      throw new TypeError('AudioBufferSourceNode.start is unavailable');
    }

    AudioBufferSourceNode.prototype.start = function startBuffer(
      this: AudioBufferSourceNode,
      ...args: Parameters<AudioBufferSourceNode['start']>
    ): void {
      Reflect.apply(start, this, args);
      const root = document.documentElement;
      root.dataset.audioPlays = String(Number(root.dataset.audioPlays ?? '0') + 1);
    };

    const postMessage: unknown = Reflect.get(ServiceWorker.prototype, 'postMessage');
    if (typeof postMessage !== 'function') {
      throw new TypeError('ServiceWorker.postMessage is unavailable');
    }

    ServiceWorker.prototype.postMessage = function postWorkerMessage(this: ServiceWorker, message: unknown, transfer?: unknown): void {
      Reflect.apply(postMessage, this, [message, transfer]);
      if (typeof message === 'object' && message !== null && 'kind' in message && message.kind === 'skladburg:notification:sound:v1') {
        const root = document.documentElement;
        root.dataset.soundCandidates = String(Number(root.dataset.soundCandidates ?? '0') + 1);
      }
    };
  });
};

const readAudioCount = (page: Page): Promise<number> => page.evaluate(() => Number(document.documentElement.dataset.audioPlays ?? '0'));
const readCandidateCount = (page: Page): Promise<number> => page.evaluate(
  () => Number(document.documentElement.dataset.soundCandidates ?? '0'),
);

const requestPlayback = (page: Page, id: string, playReply: boolean | undefined): Promise<string[]> => page.evaluate(async (candidate) => {
  const { active } = await navigator.serviceWorker.ready;
  if (active === null) {
    throw new Error('The active app service worker is missing');
  }

  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const commands: string[] = [];
    const timeout = setTimeout(() => {
      channel.port1.close();
      reject(new Error('The active app service worker did not handle the sound candidate'));
    }, 5_000);

    channel.port1.onmessage = ({ data }: MessageEvent<unknown>): void => {
      if (data === 'confirm') {
        commands.push(data);
        channel.port1.postMessage(true);
      }
      else if (data === 'play') {
        commands.push(data);
        if (candidate.playReply !== undefined) {
          channel.port1.postMessage(candidate.playReply);
        }
      }
      else if (data === 'complete') {
        clearTimeout(timeout);
        channel.port1.close();
        resolve(commands);
      }
    };

    active.postMessage({ id: candidate.id, kind: 'skladburg:notification:sound:v1' }, [channel.port2]);
  });
}, { id, playReply });

const createWarehouse = async (page: Page, name: string, address: string): Promise<void> => {
  const warehouse = createCreateWarehouseRobot(page);
  await warehouse.openForm();
  await warehouse.fillName(name);
  await warehouse.selectCity();
  await warehouse.fillAddress(address);
  await warehouse.submit();
  await warehouse.expectPanelClosed();
};

test.use({ serviceWorkers: 'allow' });

test('retries an explicit refusal and suppresses a replay after a lost playback acknowledgement', async ({ context, page }) => {
  const other = await context.newPage();
  await createNavigationRobot(page).openSection('warehouse');
  await createNavigationRobot(other).openSection('warehouse');
  await createPwaRobot(page, context).waitForPrecache();
  const id = crypto.randomUUID();

  expect(await requestPlayback(page, id, false)).toEqual(['confirm', 'play']);
  expect(await requestPlayback(other, id, undefined)).toEqual(['confirm', 'play']);
  expect(await requestPlayback(page, id, true)).toEqual([]);
});

test('only plays new notices after a gesture and shares the opt-in across tabs for one persona', async ({ context, page }) => {
  const other = await context.newPage();
  await Promise.all([
    context.addInitScript({ content: createStoreSystemThemeScript() }),
    watchAudio(page),
    watchAudio(other),
    page.emulateMedia({ colorScheme: 'light' }),
    other.setViewportSize({ height: 740, width: 360 }),
    other.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' }),
  ]);
  const notifications = createNotificationRobot(page);
  const otherNotifications = createNotificationRobot(other);
  const setting = page.getByTestId('notification-sound-setting');
  const otherSetting = other.getByTestId('notification-sound-setting');
  const preference = page.getByTestId('notification-sound-preference');
  const otherPreference = other.getByTestId('notification-sound-preference');

  await createNavigationRobot(page).openSection('warehouse');
  await createNavigationRobot(other).openSection('warehouse');
  await createTopBarRobot(page).expectDocumentTheme('light');
  await createTopBarRobot(other).expectDocumentTheme('dark');
  await createPwaRobot(page, context).waitForPrecache();
  await notifications.expectUnreadCount(1);
  await otherNotifications.expectUnreadCount(1);
  await notifications.open();
  await expect(preference).toHaveAttribute('data-state', 'off');
  await expect(setting).toHaveAccessibleName(/\S/u);
  await setting.press('Enter');
  await expect(preference).toHaveAttribute('data-state', 'on');
  await notifications.close();
  expect(await readAudioCount(page)).toBe(0);

  await createWarehouse(page, 'Склад на Южной', 'ул. Южная, 12');
  await otherNotifications.expectUnreadCount(2);
  await expect.poll(() => readAudioCount(page)).toBe(1);
  expect(await readAudioCount(other)).toBe(0);
  expect(await readCandidateCount(other)).toBe(0);

  await otherNotifications.open();
  await expect(otherPreference).toHaveAttribute('data-state', 'on');
  await otherNotifications.close();
  await createWarehouse(page, 'Склад на Северной', 'ул. Северная, 14');
  await otherNotifications.expectUnreadCount(3);
  await expect.poll(() => Promise.all([readCandidateCount(page), readCandidateCount(other)])).toEqual([2, 1]);
  const readTotal = async (): Promise<number> => (await readAudioCount(page)) + await readAudioCount(other);
  await expect.poll(readTotal).toBe(2);

  await page.reload();
  await notifications.expectUnreadCount(3);
  expect(await readAudioCount(page)).toBe(0);
  await notifications.open();
  await expect(preference).toHaveAttribute('data-state', 'on');
  expect(await readAudioCount(page)).toBe(0);

  await setting.click();
  await expect(preference).toHaveAttribute('data-state', 'off');
  await notifications.close();
  await otherNotifications.open();
  await expect(otherPreference).toHaveAttribute('data-state', 'off');
  await otherNotifications.close();
  const previousTotal = await readTotal();
  await createWarehouse(page, 'Склад на Восточной', 'ул. Восточная, 16');
  await otherNotifications.expectUnreadCount(4);
  await notifications.open();
  await notifications.markAllRead();
  expect(await readTotal()).toBe(previousTotal);

  await setting.click();
  await notifications.close();
  const personas = createPersonaRobot(page);
  await personas.selectPersona(PERSONAS.freshStorekeeper);
  await personas.expectCurrentPersona(PERSONAS.freshStorekeeper);
  await page.getByTestId('notification-center-button').click();
  await expect(preference).toHaveAttribute('data-state', 'off');

  await other.setViewportSize({ height: 375, width: 360 });
  await otherNotifications.open();
  await expect(otherNotifications.getRowWithData('Склад на Восточной')).toBeInViewport();
  await otherSetting.scrollIntoViewIfNeeded();
  await expect(otherSetting).toBeInViewport({ ratio: 1 });
});
