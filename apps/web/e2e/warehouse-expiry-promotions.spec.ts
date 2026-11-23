import type { Locator } from '@playwright/test';

import { expectNoAxeViolations } from './fixtures/axe.ts';
import { PERSONAS } from './fixtures/demoData.ts';
import { createStoreGraphicsPreferenceIfAbsentScript } from './fixtures/graphicsPreference.ts';
import {
  toObjectHash,
  toSectionHash,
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
import { createCatalogRobot } from './robots/catalog-robot.ts';
import { createPersonaRobot } from './robots/persona-robot.ts';
import { createSceneRobot } from './robots/scene-robot.ts';
import { createTopBarRobot } from './robots/top-bar-robot.ts';
import { createWarehouseRobot } from './robots/warehouse-robot.ts';

const WAREHOUSE_HASH = toObjectHash(toWarehouseRoute('80000011-0000-4000-8000-000000000000'));
const GALA_PRODUCT_ID = 'd0010002-0000-4000-8000-000000000000';
const GALA_LISTING_ID = 'd1010002-0000-4000-8000-000000000000';
const PANEL_TEST_ID = 'warehouse-expiry-promotions';
const ROW_TEST_ID = 'warehouse-expiry-promotion-row';

const expectValues = async (row: Locator, values: Record<string, string>): Promise<void> => {
  for (const [metric, expected] of Object.entries(values)) {
    await expect(row.getByTestId(`warehouse-expiry-promotion-value-${metric}`)).toHaveAttribute('data-value', expected);
  }
};

test('shows a seller expiry risk and refreshes its quote after a catalog change', async ({ browserName, context, page }, testInfo) => {
  const isWebKit = browserName === 'webkit';
  const theme = isWebKit ? 'dark' : 'light';
  const viewport = isWebKit ? PHONE_VIEWPORT : DESKTOP_VIEWPORT;
  await context.addInitScript({ content: createStoreGraphicsPreferenceIfAbsentScript('off') });
  await context.addInitScript({ content: createStoreSystemThemeScript() });

  const colleague = await context.newPage();
  const scene = createSceneRobot(page);
  scene.watchSceneChunkRequests();
  for (const tab of [page, colleague]) {
    await tab.setViewportSize(viewport);
    await tab.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  }

  const persona = createPersonaRobot(page);
  await persona.openAsPersona(WAREHOUSE_HASH, PERSONAS.freshSupplier.id);
  await createAssistantRobot(page).dismissReplica('digest');
  await createTopBarRobot(page).expectDocumentTheme(theme);
  await createWarehouseRobot(page).openStockTab();
  const toggle = page.getByTestId(`${PANEL_TEST_ID}-toggle`);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.focus();
  await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');

  const panel = page.getByTestId(PANEL_TEST_ID);
  const row = panel.locator(`[data-testid="${ROW_TEST_ID}"][data-product-id="${GALA_PRODUCT_ID}"]`);
  await expect(row).toHaveAttribute('data-state', 'offer-ready');
  await expect(row).toHaveAttribute('data-source', 'demo-history');
  await expect(row).toHaveAttribute('data-token', /\S+/u);
  const initialToken = (await row.getAttribute('data-token')) ?? '';
  await expectValues(row, {
    'available': '480000',
    'days-to-expiry': '4',
    'goods-total': '3735840',
    'min-price': '7783',
    'proposed-price': '7783',
    'sell-through': '5',
    'tier-price': '9400',
  });
  await expectNoAxeViolations(page, `[data-testid="${PANEL_TEST_ID}"]`);
  await row.screenshot({ path: testInfo.outputPath(`warehouse-expiry-promotions-${theme}.png`) });

  await createPersonaRobot(colleague).openAsPersona(toSectionHash('catalog'), PERSONAS.freshSupplier.id);
  await createAssistantRobot(colleague).dismissReplica('digest');
  const catalog = createCatalogRobot(colleague);
  await catalog.openOwnTab();
  await catalog.expectOwnOpen();
  await catalog.openOwnListing(GALA_LISTING_ID);
  await catalog.openEditor();
  await catalog.expectEditorOpen();
  await catalog.fillTierPrice(0, '110');
  await catalog.savePrice();
  await catalog.expectPriceSaved();
  await expectValues(row, {
    'goods-total': '4224000',
    'min-price': '7783',
    'proposed-price': '8800',
    'tier-price': '11000',
  });
  await expect(row).toHaveAttribute('data-token', /\S+/u);
  await expect(row).not.toHaveAttribute('data-token', initialToken);

  await catalog.togglePublication();
  await catalog.expectOwnListingPublication(GALA_LISTING_ID, false);
  await expect(row).toHaveAttribute('data-state', 'risk-without-offer');
  await expect(row).not.toHaveAttribute('data-token', /\S+/u);
  await expect(row.getByTestId('warehouse-expiry-promotion-value-proposed-price')).toHaveCount(0);
  await expectValues(row, { available: '480000' });

  await persona.selectPersona(PERSONAS.freshCustomer);
  await expect(page.getByTestId('warehouse-object-unavailable')).toBeVisible();
  await expect(toggle).toHaveCount(0);
  await expect(panel).toHaveCount(0);
  await scene.expectNoCanvas();
  expect(scene.countRequestedSceneChunks()).toBe(0);
});
