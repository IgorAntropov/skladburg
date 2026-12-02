import type {
  Locator,
  Page,
} from '@playwright/test';

import { PERSONAS } from './fixtures/demoData.ts';
import { toSectionHash } from './fixtures/routes.ts';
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
import { createNavigationRobot } from './robots/navigation-robot.ts';
import { createPersonaRobot } from './robots/persona-robot.ts';
import { createProfileMenuLocators } from './robots/profile-menu-locators.ts';
import { createTopBarRobot } from './robots/top-bar-robot.ts';

const PRODUCT_NAME = 'Груши Лесная капля';
const PRODUCT_SKU = 'MANUAL-PEAR-071';

const PACKAGING_INPUTS = [
  ['height', '180'],
  ['length', '320'],
  ['name', 'Ящик'],
  ['quantity', '12'],
  ['volume', '13824'],
  ['weight', '2500'],
  ['width', '240'],
] as const;

const getProductInput = (form: Locator, field: string): Locator => form.getByTestId(`catalog-product-${field}`).locator('input');

const openProducts = async (page: Page): Promise<void> => {
  await createCatalogRobot(page).openOwnTab();
  await page.getByTestId('catalog-products-open').click();
  await expect(page.getByTestId('catalog-products-panel')).toBeVisible();
};

const fillProduct = async (form: Locator, name: string, sku: string): Promise<void> => {
  await getProductInput(form, 'name').fill(name);
  await getProductInput(form, 'sku').fill(sku);

  for (const [field, value] of PACKAGING_INPUTS) {
    await getProductInput(form, `packaging-${field}`).fill(value);
  }
};

test.use({ reducedMotion: 'reduce' });

test('creates a product, finds it after reload and rejects a duplicate SKU', async ({ browserName, page }, testInfo) => {
  const isDesktop = browserName === 'chromium';
  const theme = isDesktop ? 'light' : 'dark';
  await page.setViewportSize(isDesktop ? DESKTOP_VIEWPORT : PHONE_VIEWPORT);
  await page.addInitScript({ content: createStoreSystemThemeScript() });
  await page.emulateMedia({ colorScheme: theme });

  const persona = createPersonaRobot(page);
  const navigation = createNavigationRobot(page);
  const catalogAddress = toSectionHash('catalog');
  await persona.openAsPersona(catalogAddress, PERSONAS.freshSupplier.id);
  await createTopBarRobot(page).expectDocumentTheme(theme);
  await createAssistantRobot(page).dismissReplica('digest');
  await openProducts(page);

  const form = page.getByTestId('catalog-product-form');
  const create = page.getByTestId('catalog-products-create');
  const submit = form.getByTestId('catalog-product-submit');
  const search = page.getByTestId('catalog-products-search').locator('input');
  const rows = page.getByTestId('catalog-product-row');
  const savedRow = rows.filter({ hasText: PRODUCT_SKU });

  await create.click();
  await expect(getProductInput(form, 'name')).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('manual-product-form.png') });
  await fillProduct(form, PRODUCT_NAME, PRODUCT_SKU);

  const quantity = getProductInput(form, 'packaging-quantity');
  await quantity.fill('1,5');
  await submit.click();
  await expect(quantity).toHaveAttribute('aria-invalid', 'true');
  await expect(quantity).toHaveValue('1,5');
  await quantity.fill('12');

  await submit.click();
  await expect(form).toHaveCount(0);
  await expect(create).toBeFocused();
  await expect(search).toHaveValue(PRODUCT_SKU);
  await expect(rows).toHaveCount(1);
  await expect(savedRow).toContainText(PRODUCT_NAME);

  await navigation.reload();
  await openProducts(page);
  await search.fill(PRODUCT_SKU);
  await expect(rows).toHaveCount(1);
  await expect(savedRow).toContainText(PRODUCT_NAME);
  await page.screenshot({ path: testInfo.outputPath('manual-product-saved.png') });
  await page.getByTestId('catalog-products-back').click();
  await expect(page.getByTestId('catalog-products-open')).toBeFocused();
  await openProducts(page);

  await create.click();
  await fillProduct(form, 'Груши Зимняя капля', PRODUCT_SKU);
  await submit.click();
  const skuInput = getProductInput(form, 'sku');
  await expect(skuInput).toHaveAttribute('aria-invalid', 'true');
  await expect(skuInput).toBeFocused();

  const leave = form.getByTestId('catalog-product-leave-confirm');
  await form.getByTestId('catalog-product-cancel').click();
  await expect(leave).toBeVisible();
  await leave.getByTestId('catalog-product-leave-confirm-stay').click();
  await expect(skuInput).toHaveValue(PRODUCT_SKU);

  if (isDesktop) {
    await navigation.clickSection('network');
  }
  else {
    const profile = createProfileMenuLocators(page);
    await profile.button.click();
    await profile.menu.getByTestId('profile-section-network').click();
  }

  await expect(leave).toBeVisible();
  await leave.getByTestId('catalog-product-leave-confirm-leave').click();
  await expect(page.getByTestId('page-network')).toBeVisible();
  await expect(form).toHaveCount(0);
});
