import type {
  Locator,
  Page,
} from '@playwright/test';

import { AvailabilityStatus } from '@skladburg/contracts/catalog/v1/catalog';

import {
  DAIRY_SPHERE_ID,
  PERSONAS,
  SHOWCASE_SPHERE,
} from './fixtures/demoData.ts';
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
const LISTING_PRODUCT_NAME = 'Груши Садовая капля';
const LISTING_PRODUCT_SKU = 'MANUAL-PEAR-LISTING-072';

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

test('creates a listing from a product, publishes it and reopens the same listing', async ({ browserName, page }, testInfo) => {
  const isDesktop = browserName === 'chromium';
  const theme = isDesktop ? 'light' : 'dark';
  await page.setViewportSize(isDesktop ? DESKTOP_VIEWPORT : PHONE_VIEWPORT);
  await page.addInitScript({ content: createStoreSystemThemeScript() });
  await page.emulateMedia({ colorScheme: theme });

  const catalog = createCatalogRobot(page);
  const navigation = createNavigationRobot(page);
  await createPersonaRobot(page).openAsPersona(toSectionHash('catalog'), PERSONAS.freshSupplier.id);
  await createTopBarRobot(page).expectDocumentTheme(theme);
  await createAssistantRobot(page).dismissReplica('digest');
  await openProducts(page);

  const productForm = page.getByTestId('catalog-product-form');
  const row = page.getByTestId('catalog-product-row').filter({ hasText: LISTING_PRODUCT_SKU });
  const createListing = row.getByTestId('catalog-listing-create');
  await page.getByTestId('catalog-products-create').click();
  await fillProduct(productForm, LISTING_PRODUCT_NAME, LISTING_PRODUCT_SKU);
  await productForm.getByTestId('catalog-product-submit').click();
  await expect(row).toBeVisible();
  await createListing.click();

  const listingForm = page.getByTestId('catalog-listing-create-form');
  await listingForm.getByTestId('catalog-listing-create-cancel').click();
  await expect(listingForm).toHaveCount(0);
  await expect(createListing).toBeFocused();
  await createListing.click();

  const spherePicker = listingForm.getByTestId('catalog-listing-sphere-picker').locator('select');
  const minimum = listingForm.getByTestId('catalog-listing-min-quantity').locator('input');
  const step = listingForm.getByTestId('catalog-listing-step').locator('input');
  const submitListing = listingForm.getByTestId('catalog-listing-create-submit');
  await spherePicker.selectOption(SHOWCASE_SPHERE.id);
  await spherePicker.selectOption(DAIRY_SPHERE_ID);
  const removeSphere = listingForm.getByTestId('catalog-listing-sphere-remove');
  await expect(removeSphere).toHaveCount(2);
  await removeSphere.last().click();
  await expect(removeSphere).toHaveCount(1);
  await expect(spherePicker.locator(`option[value="${DAIRY_SPHERE_ID}"]`)).toHaveCount(1);
  await expect(spherePicker.locator(`option[value="${SHOWCASE_SPHERE.id}"]`)).toHaveCount(0);

  await minimum.fill('5');
  await step.fill('2');
  await submitListing.click();
  await expect(minimum).toHaveAttribute('aria-invalid', 'true');
  await expect(minimum).toHaveValue('5');
  await page.screenshot({ path: testInfo.outputPath('manual-listing-validation.png') });
  await minimum.fill('6');
  await submitListing.click();

  const inspector = page.getByTestId('listing-inspector');
  await expect(page).toHaveURL(/#\/listings\/[\da-f-]+$/u);
  const listingHash = new URL(page.url()).hash;
  await expect(inspector.getByTestId('listing-own').locator('[data-publication="draft"]')).toBeVisible();
  await catalog.openEditor();
  await catalog.expectEditorOpen();

  const editor = inspector.getByTestId('listing-editor');
  const warehouse = editor.getByTestId(/^listing-warehouse-.*-status$/u).first().locator('select');
  await warehouse.selectOption(String(AvailabilityStatus.ON_ORDER));
  await editor.getByTestId('listing-save').click();
  await expect(editor.getByTestId('listing-position-form').locator('[role="status"]')).toBeVisible();
  await editor.getByTestId('listing-tier-0-min').locator('input').fill('6');
  await catalog.fillTierPrice(0, '72,50');
  await catalog.savePrice();
  await catalog.expectPriceSaved();
  await catalog.togglePublication();
  await expect(editor.getByTestId('listing-publication').locator('[data-publication="published"]')).toBeVisible();
  await editor.getByTestId('listing-editor-back').click();

  await navigation.openSection('catalog');
  await navigation.reload();
  await openProducts(page);
  await page.getByTestId('catalog-products-search').locator('input').fill(LISTING_PRODUCT_SKU);
  await expect(page.getByTestId('catalog-product-row')).toHaveCount(1);
  await expect(createListing).toHaveCount(0);
  const openListing = row.getByTestId('catalog-product-open-listing');
  await expect(openListing).toHaveAttribute('href', listingHash);
  await openListing.click();
  await navigation.expectAddress(listingHash);
  await expect(inspector.getByTestId('listing-own').locator('[data-publication="published"]')).toBeVisible();
});
