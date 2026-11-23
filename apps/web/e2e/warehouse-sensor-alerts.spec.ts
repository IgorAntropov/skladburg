import type { Notification } from '@skladburg/contracts/notification/v1/notification';
import type { WarehouseSensorChannel } from '@skladburg/contracts/wms/v1/warehouse_sensors';

import { timestampMs } from '@bufbuild/protobuf/wkt';
import { NotificationService } from '@skladburg/contracts/notification/v1/notification';
import { sensorsChannel } from '@skladburg/contracts/runtime';
import {
  WarehouseSensorChannelKind,
  WarehouseSensorService,
} from '@skladburg/contracts/wms/v1/warehouse_sensors';

import type { EngineWorkerRobotValue } from './robots/engine-worker-robot.ts';

import {
  OWN_NETWORK_SITES,
  PERSONAS,
} from './fixtures/demoData.ts';
import { freezeEngineClock } from './fixtures/engineClock.ts';
import { createStoreGraphicsPreferenceIfAbsentScript } from './fixtures/graphicsPreference.ts';
import {
  toObjectHash,
  toWarehouseRoute,
} from './fixtures/routes.ts';
import {
  expect,
  test,
} from './fixtures/test.ts';
import { createStoreSystemThemeScript } from './fixtures/themePreference.ts';
import { PHONE_VIEWPORT } from './fixtures/viewports.ts';
import { callYardWorker } from './fixtures/yardPolicyQueue.ts';
import { createAssistantRobot } from './robots/assistant-robot.ts';
import { DEAL_CUSTOMER } from './robots/deal-worker-robot.ts';
import { changeStoredEngineMetadata } from './robots/engine-storage-robot.ts';
import { createEngineWorkerRobot } from './robots/engine-worker-robot.ts';
import { createNotificationRobot } from './robots/notification-robot.ts';
import { createPersonaRobot } from './robots/persona-robot.ts';
import { createSceneRobot } from './robots/scene-robot.ts';
import { createWarehouseRobot } from './robots/warehouse-robot.ts';

const KAZAN = { warehouseId: OWN_NETWORK_SITES[2].id };
const MINUTE_MS = 60_000;
const WAREHOUSE_HASH = toObjectHash(toWarehouseRoute(KAZAN.warehouseId));
const BUYER_PERSONA_ID = '90000009-0000-4000-8000-000000000000';
const TEMPERATURE_CHANNEL_ID = '8e000003-0000-4000-8000-000000000002';

const readTemperature = async (worker: EngineWorkerRobotValue): Promise<undefined | WarehouseSensorChannel> => {
  const { devices } = await callYardWorker(worker, WarehouseSensorService.method.getWarehouseSensors, KAZAN);
  return devices[0]?.channels.find(channel => channel.kind === WarehouseSensorChannelKind.TEMPERATURE);
};

const readAlertNotices = async (worker: EngineWorkerRobotValue): Promise<Notification[]> => {
  const { notifications } = await callYardWorker(worker, NotificationService.method.listNotifications, { page: { pageSize: 30 } });
  return notifications.filter(notification => notification.params.case === 'warehouseSensorAlert');
};

test('shows cold room readings without 3D only to permitted viewers', async ({ browserName, page }, testInfo) => {
  test.setTimeout(75_000);
  await page.addInitScript({ content: createStoreSystemThemeScript() });
  await page.emulateMedia({ colorScheme: browserName === 'webkit' ? 'dark' : 'light', reducedMotion: 'reduce' });
  if (browserName === 'webkit') {
    await page.setViewportSize(PHONE_VIEWPORT);
  }
  const scene = createSceneRobot(page);
  scene.watchSceneChunkRequests();
  const warehouse = createWarehouseRobot(page);
  const persona = createPersonaRobot(page);
  await persona.openAsPersona(WAREHOUSE_HASH, PERSONAS.freshCustomer.id);
  await createAssistantRobot(page).dismissReplica('digest');
  await warehouse.openSensorsTab();
  const panel = page.getByTestId('warehouse-sensors');
  const status = panel.getByTestId(/^warehouse-sensor-status-/u);
  const readings = panel.getByTestId(/^warehouse-sensor-reading-/u);
  const temperature = panel.getByTestId(`warehouse-sensor-reading-${TEMPERATURE_CHANNEL_ID}`);
  const humidity = panel.getByTestId('warehouse-sensor-reading-8e000003-0000-4000-8000-000000000003');
  const door = panel.getByTestId('warehouse-sensor-reading-8e000003-0000-4000-8000-000000000004');
  const co2 = panel.getByTestId('warehouse-sensor-reading-8e000003-0000-4000-8000-000000000005');
  await expect(readings).toHaveCount(4);
  await expect(panel).toContainText('КЛ-01');
  await expect(panel).toContainText('Z01');
  await expect(status).toHaveAttribute('data-state', 'normal');
  await expect(temperature).toContainText('4');
  await expect(humidity).toContainText('72');
  await expect(co2).toContainText('560');
  const closedDoor = await door.innerText();
  expect(closedDoor.trim()).not.toBe('');
  const advance = await freezeEngineClock(page);
  await advance(4 * MINUTE_MS);
  await expect(status).toHaveAttribute('data-state', 'active');
  await expect(status).toContainText(/Z01.*8,5\s*°C.*8\s*°C/u);
  await expect(temperature).toContainText('8,5');
  await expect(humidity).toContainText('78');
  await expect(door).not.toHaveText(closedDoor);
  await expect(co2).toContainText('500');
  await panel.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('warehouse-cold-room-alert.png') });
  await temperature.click();
  const history = panel.locator('li').filter({ has: page.getByTestId(`warehouse-sensor-reading-${TEMPERATURE_CHANNEL_ID}`) }).locator('dd');
  await expect(history).toHaveCount(5);
  await expect(history.first()).toHaveText(await temperature.innerText());
  await expect(history.last()).toContainText('4');
  await advance(3 * MINUTE_MS);
  await expect(status).toHaveAttribute('data-state', 'resolved');
  await expect(status).toContainText(/Z01.*7\s*°C/u);
  await expect(temperature).toContainText('7');
  await expect(door).toHaveText(closedDoor);
  await expect(history).toHaveCount(8);
  await expect(history.first()).toHaveText(await temperature.innerText());
  await page.goto(`./${toObjectHash(toWarehouseRoute(OWN_NETWORK_SITES[0].id))}`);
  await warehouse.openSensorsTab();
  await expect(page.getByTestId('warehouse-sensors-empty')).toBeVisible();
  await expect(readings).toHaveCount(0);
  await persona.selectPersona({ ...PERSONAS.freshCustomer, id: BUYER_PERSONA_ID });
  await page.goto(`./${WAREHOUSE_HASH}`);
  const workspace = page.getByTestId('warehouse-workspace');
  await expect(workspace).toBeVisible();
  await expect(workspace.locator('button[id$="-trigger-sensors"]')).toHaveCount(0);
  await expect(panel).toHaveCount(0);
  await scene.expectNoCanvas();
  expect(scene.countRequestedSceneChunks()).toBe(0);
});

test('updates one cold room alert in two open notification centers and preserves its read state', async ({ context, page }) => {
  test.setTimeout(95_000);
  const control = await context.newPage();
  const seed = await createEngineWorkerRobot(control, DEAL_CUSTOMER);
  let startMs: number;
  try {
    await expect.poll(seed.readStartup).toMatchObject({ kind: 'ready', storage: 'indexed-db' });
    const first = (await readTemperature(seed))?.readings[0]?.measuredAt;
    if (first === undefined) {
      throw new Error('Missing initial temperature in the Kazan warehouse');
    }
    startMs = timestampMs(first);
  }
  finally {
    await seed.stop();
  }
  await changeStoredEngineMetadata(control, { isClockPaused: false, seedVersionOffset: 0, timeScale: 10, worldTimeMs: startMs });
  const observer = await createEngineWorkerRobot(control, DEAL_CUSTOMER);
  try {
    await expect.poll(observer.readStartup).toMatchObject({ kind: 'ready', storage: 'indexed-db' });
    const subscription = await observer.subscribe(sensorsChannel(KAZAN.warehouseId));
    if (subscription.kind !== 'subscribed') {
      throw new Error('Missing subscription to the Kazan sensor channel');
    }
    const other = await context.newPage();
    const pages = [page, other];
    await Promise.all(pages.map(tab => tab.addInitScript({ content: createStoreSystemThemeScript() })));
    await other.addInitScript({ content: createStoreGraphicsPreferenceIfAbsentScript('off') });
    await other.setViewportSize(PHONE_VIEWPORT);
    await page.emulateMedia({ colorScheme: 'light' });
    await other.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await Promise.all(pages.map(tab => tab.goto('./#/network')));
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(other.locator('html')).toHaveAttribute('data-theme', 'dark');
    const centers = pages.map(createNotificationRobot);
    await Promise.all(centers.map(center => center.open()));
    await expect.poll(() => readAlertNotices(observer), { timeout: 35_000 }).toHaveLength(1);
    const [notice] = await readAlertNotices(observer);
    const alert = (await readTemperature(observer))?.alert;
    if (notice?.params.case !== 'warehouseSensorAlert' || alert?.openedAt === undefined) {
      throw new Error('Missing confirmed cold room alert');
    }
    expect(notice.params.value).toEqual(alert);
    expect(timestampMs(alert.openedAt)).toBe(startMs + 4 * MINUTE_MS);
    expect(alert.resolvedAt).toBeUndefined();
    for (const center of centers) {
      await expect(center.getRowById(notice.id)).toContainText('8,5');
    }
    await createNotificationRobot(page).markAllRead();
    await expect.poll(async () => (await readTemperature(observer))?.alert?.resolvedAt, { timeout: 30_000 }).toBeDefined();
    for (const center of centers) {
      const row = center.getRowById(notice.id);
      await expect(row).toContainText('Температура в норме');
      await center.expectRead(row);
    }
    const notices = await readAlertNotices(observer);
    expect(notices).toHaveLength(1);
    const closed = (await readTemperature(observer))?.alert;
    expect(closed).toMatchObject({ id: alert.id, openedAt: alert.openedAt, resolvedDeciCelsius: 70 });
    expect(closed?.resolvedAt === undefined ? undefined : timestampMs(closed.resolvedAt)).toBe(startMs + 7 * MINUTE_MS);
    expect(notices[0]).toMatchObject({ id: notice.id, params: { case: 'warehouseSensorAlert', value: closed } });
    expect((await observer.readEvents(subscription.id)).map(event => event.payload.case)).toEqual([
      'warehouseSensorAlertsChanged', 'warehouseSensorAlertsChanged',
    ]);
  }
  finally {
    await observer.stop();
  }
});
