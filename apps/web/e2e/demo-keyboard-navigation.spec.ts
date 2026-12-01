import type {
  Locator,
  Page,
} from '@playwright/test';

import {
  NEW_WAREHOUSE,
  OWN_NETWORK_SITES,
} from './fixtures/demoData.ts';
import { FIRST_SECTION } from './fixtures/routes.ts';
import {
  expect,
  test,
} from './fixtures/test.ts';
import { createStoreSystemThemeScript } from './fixtures/themePreference.ts';
import {
  DESKTOP_VIEWPORT,
  PHONE_VIEWPORT,
} from './fixtures/viewports.ts';
import { createCreateWarehouseRobot } from './robots/create-warehouse-robot.ts';
import { createNavigationRobot } from './robots/navigation-robot.ts';
import { createNetworkRobot } from './robots/network-robot.ts';
import { createNotificationRobot } from './robots/notification-robot.ts';
import { createTopBarRobot } from './robots/top-bar-robot.ts';

const [FIRST_WAREHOUSE] = OWN_NETWORK_SITES;

const reachByKey = async (page: Page, target: Locator, key: string): Promise<void> => {
  await expect(target).toBeVisible();
  for (let step = 0; step < 40; step++) {
    if (await target.evaluate(element => element === document.activeElement)) {
      return;
    }

    await page.keyboard.press(key);
  }

  await expect(target).toBeFocused();
};

const expectVisibleFocus = async (target: Locator): Promise<void> => {
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport();
  expect(await target.evaluate((element) => {
    const style = getComputedStyle(element);
    return element.matches(':focus-visible') && style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) >= 2;
  })).toBe(true);
};

test.use({ reducedMotion: 'reduce', viewport: DESKTOP_VIEWPORT });

test('opens a warehouse from the start page through the HTML list with the keyboard', async ({ browserName, page }) => {
  const tabKey = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const navigation = createNavigationRobot(page);
  const network = createNetworkRobot(page);
  const openDemo = page.getByTestId('demo-open');
  const firstSite = page.getByTestId('network-site-row').and(page.locator(`[data-site-id="${FIRST_WAREHOUSE.id}"]`));

  await page.goto('./demo/');
  await page.keyboard.press(tabKey);
  await expectVisibleFocus(openDemo);
  await page.keyboard.press(tabKey);
  await expectVisibleFocus(page.getByTestId('demo-document-privacy'));
  await page.keyboard.press(`Shift+${tabKey}`);
  await expectVisibleFocus(openDemo);
  await page.keyboard.press('Enter');
  await navigation.expectSection(FIRST_SECTION);

  await expect(page.getByTestId('hud-zone-scene').locator('canvas')).toHaveCount(0);
  await reachByKey(page, firstSite, tabKey);
  await expectVisibleFocus(firstSite);
  await page.keyboard.press('Enter');
  await network.expectSiteInspector(FIRST_WAREHOUSE);
  await network.expectRowSelected(FIRST_WAREHOUSE.id);

  const openWarehouse = page.getByTestId('network-inspector-open-warehouse');
  await reachByKey(page, openWarehouse, tabKey);
  await expectVisibleFocus(openWarehouse);
  await page.keyboard.press('Space');
  await network.expectWarehouseOpened(FIRST_WAREHOUSE.id);
  await expect(page.getByTestId('warehouse-workspace')).toBeVisible();
});

test('cancels and submits the warehouse form using the keyboard', async ({ browserName, page }) => {
  const tabKey = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const navigation = createNavigationRobot(page);
  const warehouse = createCreateWarehouseRobot(page);
  const warehouseLink = page.getByTestId('app-nav-link-warehouse');
  const openForm = page.getByTestId('create-warehouse-button');
  const form = page.getByTestId('create-warehouse-panel');
  const city = form.locator('[name="cityId"]');
  const address = form.locator('[name="address"]');
  const submit = form.getByTestId('create-warehouse-submit');

  await navigation.openRoot();
  await navigation.expectSection(FIRST_SECTION);
  await reachByKey(page, warehouseLink, tabKey);
  await expectVisibleFocus(warehouseLink);
  await page.keyboard.press('Enter');
  await navigation.expectSection('warehouse');

  await reachByKey(page, openForm, tabKey);
  await page.keyboard.press('Space');
  await warehouse.expectNameFocused();
  await page.keyboard.press(tabKey);
  await expect(city).toBeFocused();
  await page.keyboard.press(`Shift+${tabKey}`);
  await warehouse.expectNameFocused();
  await page.keyboard.press('Escape');
  await warehouse.expectPanelClosed();
  await warehouse.expectButtonFocused();

  await page.keyboard.press('Enter');
  await warehouse.expectNameFocused();
  await page.keyboard.insertText(NEW_WAREHOUSE.name);
  await page.keyboard.press(tabKey);
  await expect(city).toBeFocused();
  await warehouse.selectCity();
  await page.keyboard.press(tabKey);
  await expect(address).toBeFocused();
  await page.keyboard.insertText(NEW_WAREHOUSE.address);
  await reachByKey(page, submit, tabKey);
  await page.keyboard.press('Space');
  await warehouse.expectPanelClosed();
  await warehouse.expectNewWarehouseCount(1);
  await warehouse.expectButtonFocused();
});

test('keeps the warehouse form open when Escape cancels text composition', async ({ browserName, page }) => {
  const tabKey = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const warehouse = createCreateWarehouseRobot(page);
  const openForm = page.getByTestId('create-warehouse-button');
  const name = page.getByTestId('create-warehouse-panel').locator('[name="name"]');

  await createNavigationRobot(page).openSection('warehouse');
  await reachByKey(page, openForm, tabKey);
  await page.keyboard.press('Enter');
  await warehouse.expectNameFocused();
  await page.keyboard.insertText(NEW_WAREHOUSE.name);
  await name.dispatchEvent('keydown', { bubbles: true, isComposing: true, key: 'Escape' });
  await expect(name).toHaveValue(NEW_WAREHOUSE.name);
  await warehouse.expectNameFocused();
  await page.keyboard.press('Escape');
  await warehouse.expectPanelClosed();
  await warehouse.expectButtonFocused();
});

test('uses the HUD dialog and profile navigation on a narrow screen', async ({ browserName, page }) => {
  const tabKey = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const notifications = createNotificationRobot(page);
  const launcher = page.getByTestId('notification-center-button');
  const panel = page.getByTestId('notification-center-panel');
  const profileButton = page.getByTestId('profile-button');
  const warehouseMenuItem = page.getByTestId('profile-section-warehouse');

  await page.setViewportSize(PHONE_VIEWPORT);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript({ content: createStoreSystemThemeScript() });
  await createNavigationRobot(page).openRoot();
  await expect(page.getByTestId('page-network')).toBeVisible();
  await createTopBarRobot(page).expectDocumentTheme('dark');
  await reachByKey(page, launcher, tabKey);
  await expectVisibleFocus(launcher);
  await page.keyboard.press('Space');
  await notifications.expectOpen();
  await expect(panel).toBeFocused();
  await reachByKey(page, panel.getByTestId('notification-center-mark-all'), tabKey);
  await page.keyboard.press('Space');
  await notifications.expectUnreadCount(0);
  await notifications.close();
  await expectVisibleFocus(launcher);

  await page.keyboard.press(tabKey);
  await expectVisibleFocus(profileButton);
  await page.keyboard.press('Space');
  await reachByKey(page, warehouseMenuItem, 'ArrowDown');
  await expect(warehouseMenuItem).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('page-warehouse')).toBeVisible();
  await expect(profileButton).toHaveAttribute('aria-expanded', 'false');
});
