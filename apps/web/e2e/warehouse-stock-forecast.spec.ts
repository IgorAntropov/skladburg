import type { Locator } from '@playwright/test';

import { expectNoAxeViolations } from './fixtures/axe.ts';
import {
  OWN_NETWORK_SITES,
  PERSONAS,
} from './fixtures/demoData.ts';
import { freezeEngineClock } from './fixtures/engineClock.ts';
import {
  toObjectHash,
  toWarehouseRoute,
} from './fixtures/routes.ts';
import {
  expect,
  test,
} from './fixtures/test.ts';
import { createStoreSystemThemeScript } from './fixtures/themePreference.ts';
import {
  DESKTOP_VIEWPORT,
  PHONE_VIEWPORT,
} from './fixtures/viewports.ts';
import { createAssistantRobot } from './robots/assistant-robot.ts';
import { createNavigationRobot } from './robots/navigation-robot.ts';
import { createPersonaRobot } from './robots/persona-robot.ts';
import { createSceneRobot } from './robots/scene-robot.ts';
import { createTopBarRobot } from './robots/top-bar-robot.ts';
import { createWarehouseRobot } from './robots/warehouse-robot.ts';

const FORECAST_WAREHOUSE = toWarehouseRoute(OWN_NETWORK_SITES[0].id);
const OTHER_WAREHOUSE = toWarehouseRoute(OWN_NETWORK_SITES[1].id);
const WORLD_DAY_MS = 86_400_000;
const METRICS = {
  available: 240_000,
  consumed: 3_360_000,
  coverage: 200,
  daily: 120_000,
} as const;

const expectCompleteForecast = async (forecast: Locator): Promise<void> => {
  await expect(forecast).toBeVisible();
  await expect(forecast).toHaveAttribute('data-state', 'ready');
  await expect(forecast).toHaveAttribute('data-source', 'demo-history');
  await expect(forecast).toHaveAttribute('data-observed-days', '28');
  await expect(forecast).toContainText('Яблоки Голден, 1 сорт');
  for (const [metric, amount] of Object.entries(METRICS)) {
    await expect(forecast.getByTestId(`warehouse-stock-forecast-${metric}`)).toHaveAttribute('data-value', String(amount));
  }
};

test('reads stock coverage from the customer forecast and keeps it private after changing warehouses', async ({
  browserName, page,
}, testInfo) => {
  const theme = browserName === 'webkit' ? 'dark' : 'light';
  await page.addInitScript({ content: createStoreSystemThemeScript() });
  await page.setViewportSize(browserName === 'webkit' ? PHONE_VIEWPORT : DESKTOP_VIEWPORT);
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });

  const navigation = createNavigationRobot(page);
  const persona = createPersonaRobot(page);
  const scene = createSceneRobot(page);
  const topBar = createTopBarRobot(page);
  const warehouse = createWarehouseRobot(page);
  const forecast = page.getByTestId('warehouse-stock-forecast');
  const toggle = page.getByTestId('warehouse-stock-forecast-toggle');
  const openForecast = async (): Promise<void> => {
    await warehouse.openStockTab();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  };

  scene.watchSceneChunkRequests();
  await persona.openAsPersona(toObjectHash(FORECAST_WAREHOUSE), PERSONAS.freshCustomer.id);
  await createAssistantRobot(page).dismissReplica('digest');
  await topBar.expectDocumentTheme(theme);
  await openForecast();
  await expectCompleteForecast(forecast);
  await forecast.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath(`warehouse-stock-forecast-${theme}.png`) });
  await expectNoAxeViolations(page, '[data-testid="warehouse-stock-forecast"]');

  await navigation.reload();
  await openForecast();
  await expectCompleteForecast(forecast);

  const advance = await freezeEngineClock(page);
  await advance(WORLD_DAY_MS);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(forecast).toHaveAttribute('data-state', 'insufficient-history');
  await expect(forecast).toHaveAttribute('data-observed-days', '27');
  await expect(forecast.getByTestId('warehouse-stock-forecast-available')).toHaveAttribute('data-value', '240000');
  await expect(forecast.getByTestId('warehouse-stock-forecast-daily')).toHaveCount(0);
  await expect(forecast.getByTestId('warehouse-stock-forecast-coverage')).toHaveCount(0);

  await topBar.requestReset();
  await topBar.resetFromConfirm();
  await topBar.expectResetConfirmClosed();
  await navigation.openSection('network');
  await navigation.expectSection('network');
  await navigation.openObject(FORECAST_WAREHOUSE);
  await openForecast();
  await expectCompleteForecast(forecast);

  await navigation.openObject(OTHER_WAREHOUSE);
  await openForecast();
  await expect(page.getByTestId('warehouse-stock-forecast-empty')).toBeVisible();
  await expect(forecast).toHaveCount(0);
  await navigation.openObject(FORECAST_WAREHOUSE);
  await openForecast();
  await expectCompleteForecast(forecast);
  await persona.selectPersona(PERSONAS.constructionCustomer);
  await expect(page.getByTestId('warehouse-object-unavailable')).toBeVisible();
  await expect(toggle).toHaveCount(0);
  await expect(forecast).toHaveCount(0);
  await scene.expectNoCanvas();
  expect(scene.countRequestedSceneChunks()).toBe(0);
});
