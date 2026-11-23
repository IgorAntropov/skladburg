import type {
  Locator,
  Page,
} from '@playwright/test';

import { expectNoAxeViolations } from './fixtures/axe.ts';
import {
  DIRECTORY_ORGANIZATIONS,
  GOLDEN_APPLES,
  OWN_NETWORK_SITES,
  PERSONAS,
} from './fixtures/demoData.ts';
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
import {
  DESKTOP_VIEWPORT,
  PHONE_VIEWPORT,
} from './fixtures/viewports.ts';
import { createAssistantRobot } from './robots/assistant-robot.ts';
import { createPersonaRobot } from './robots/persona-robot.ts';
import { createSceneRobot } from './robots/scene-robot.ts';
import { createTopBarRobot } from './robots/top-bar-robot.ts';
import { createWarehouseRobot } from './robots/warehouse-robot.ts';

const WAREHOUSE_HASH = toObjectHash(toWarehouseRoute(OWN_NETWORK_SITES[0].id));
const POLICY_TEST_ID = 'warehouse-supply-policy';
const SUPPLIER = DIRECTORY_ORGANIZATIONS.supplier1;
const CARRIER = DIRECTORY_ORGANIZATIONS.carrier1;

type PolicyInputValue = 'budget' | 'limit' | 'safety' | 'target';
type PolicySelectValue = 'carrier' | 'supplier';

const policyInput = (policy: Locator, field: PolicyInputValue): Locator =>
  policy.getByTestId(`${POLICY_TEST_ID}-${field}`).locator('input');
const policySelect = (policy: Locator, field: PolicySelectValue): Locator =>
  policy.getByTestId(`${POLICY_TEST_ID}-${field}`).locator('select');
const policyValue = (policy: Locator, field: PolicyInputValue | PolicySelectValue): Locator =>
  policy.getByTestId(`${POLICY_TEST_ID}-value-${field}`);

const openPolicy = async (page: Page): Promise<void> => {
  await createWarehouseRobot(page).openStockTab();
  const forecast = page.getByTestId('warehouse-stock-forecast-toggle');
  await expect(forecast).toBeVisible();
  if (await forecast.getAttribute('aria-expanded') === 'false') {
    await forecast.click();
  }
  await expect(page.getByTestId('warehouse-stock-forecast')).toContainText(GOLDEN_APPLES.name);
  await page.getByTestId(`${POLICY_TEST_ID}-open`).click();
  await expect(page.getByTestId(POLICY_TEST_ID)).toBeVisible();
};

const expectSavedDays = async (policy: Locator, targetDays: number, safetyDays: number): Promise<void> => {
  await expect(policyValue(policy, 'target')).toHaveText(new RegExp(`^${String(targetDays)}(?:\\s|$)`, 'u'));
  await expect(policyValue(policy, 'safety')).toHaveText(new RegExp(`^${String(safetyDays)}(?:\\s|$)`, 'u'));
};

const expectPreferencesAndLimits = async (policy: Locator): Promise<void> => {
  await expect(policyValue(policy, 'supplier')).toHaveText(SUPPLIER.name);
  await expect(policyValue(policy, 'carrier')).toHaveText(CARRIER.name);
  await expect(policyValue(policy, 'budget')).toHaveText('125\u00a0000\u00a0₽');
  await expect(policyValue(policy, 'limit')).toHaveText('27\u00a0500\u00a0₽');
};

test('saves stock policy and reconciles two drafts across tabs', async ({ browserName, context, page }, testInfo) => {
  const theme = browserName === 'webkit' ? 'dark' : 'light';
  const viewport = browserName === 'webkit' ? PHONE_VIEWPORT : DESKTOP_VIEWPORT;
  await context.addInitScript({ content: createStoreGraphicsPreferenceIfAbsentScript('off') });
  await context.addInitScript({ content: createStoreSystemThemeScript() });
  const colleague = await context.newPage();
  const editors = [page, colleague];
  const scenes = editors.map(createSceneRobot);
  for (const scene of scenes) {
    scene.watchSceneChunkRequests();
  }
  for (const editor of editors) {
    await editor.setViewportSize(viewport);
    await editor.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  }

  const policy = page.getByTestId(POLICY_TEST_ID);
  const edit = policy.getByTestId(`${POLICY_TEST_ID}-edit`);
  const form = policy.getByTestId(`${POLICY_TEST_ID}-form`);
  const save = policy.getByTestId(`${POLICY_TEST_ID}-save`);
  const colleaguePolicy = colleague.getByTestId(POLICY_TEST_ID);
  const draft = colleaguePolicy.getByTestId(`${POLICY_TEST_ID}-form`);
  const conflict = colleaguePolicy.getByTestId(`${POLICY_TEST_ID}-conflict`);
  const current = colleaguePolicy.getByTestId(`${POLICY_TEST_ID}-current`);

  await createPersonaRobot(page).openAsPersona(WAREHOUSE_HASH, PERSONAS.freshCustomer.id);
  await createAssistantRobot(page).dismissReplica('digest');
  await createTopBarRobot(page).expectDocumentTheme(theme);
  await openPolicy(page);
  await expect(policy.getByTestId(`${POLICY_TEST_ID}-empty`)).toBeVisible();
  await edit.click();
  await expect(form).toBeVisible();
  await policyInput(form, 'target').fill('6');
  await policyInput(form, 'safety').fill('1');
  await policySelect(form, 'supplier').selectOption(SUPPLIER.id);
  await policySelect(form, 'carrier').selectOption(CARRIER.id);
  await policyInput(form, 'budget').fill('125000');
  await policyInput(form, 'limit').fill('27500');
  await save.click();
  await expect(form).toHaveCount(0);
  await expectSavedDays(policy, 6, 1);
  await expectPreferencesAndLimits(policy);

  await page.reload();
  await openPolicy(page);
  await expectSavedDays(policy, 6, 1);
  await expectPreferencesAndLimits(policy);

  const colleaguePersona = createPersonaRobot(colleague);
  await colleaguePersona.openAsPersona(WAREHOUSE_HASH, PERSONAS.freshCustomer.id);
  await createAssistantRobot(colleague).dismissReplica('digest');
  await openPolicy(colleague);
  await expectSavedDays(colleaguePolicy, 6, 1);
  await edit.click();
  await colleaguePolicy.getByTestId(`${POLICY_TEST_ID}-edit`).click();
  await expect(policyInput(draft, 'target')).toHaveValue('6');
  await policyInput(draft, 'target').fill('7');
  await policyInput(draft, 'safety').fill('2');
  await policyInput(form, 'target').fill('8');
  await save.click();
  await expectSavedDays(policy, 8, 1);

  await expect(conflict).toBeVisible();
  await colleaguePolicy.getByTestId(`${POLICY_TEST_ID}-compare`).click();
  await expect(current).toBeVisible();
  await expectSavedDays(current, 8, 1);
  await expect(policyInput(draft, 'target')).toHaveValue('7');
  await expect(policyInput(draft, 'safety')).toHaveValue('2');
  await expectNoAxeViolations(colleague, `[data-testid="${POLICY_TEST_ID}"]`);
  await conflict.screenshot({ path: testInfo.outputPath(`warehouse-supply-policy-conflict-${theme}.png`) });
  await colleaguePolicy.getByTestId(`${POLICY_TEST_ID}-keep-draft`).click();
  await expect(conflict).toHaveCount(0);
  await expect(policyInput(draft, 'target')).toHaveValue('7');
  await expect(policyInput(draft, 'safety')).toHaveValue('2');
  await expectSavedDays(policy, 8, 1);
  await colleaguePolicy.getByTestId(`${POLICY_TEST_ID}-save`).click();
  await expect(draft).toHaveCount(0);
  await expectSavedDays(colleaguePolicy, 7, 2);
  await expectSavedDays(policy, 7, 2);
  await expectPreferencesAndLimits(policy);

  await colleaguePolicy.getByTestId(`${POLICY_TEST_ID}-close`).click();
  await colleaguePersona.selectPersona(PERSONAS.freshBuyer);
  await openPolicy(colleague);
  await expectSavedDays(colleaguePolicy, 7, 2);
  await expect(colleaguePolicy.getByTestId(`${POLICY_TEST_ID}-edit`)).toHaveCount(0);
  await expect(draft).toHaveCount(0);
  await colleaguePersona.selectPersona(PERSONAS.constructionCustomer);
  await expect(colleague.getByTestId('warehouse-object-unavailable')).toBeVisible();
  await expect(colleague.getByTestId(`${POLICY_TEST_ID}-open`)).toHaveCount(0);
  await expect(colleaguePolicy).toHaveCount(0);
  for (const scene of scenes) {
    await scene.expectNoCanvas();
    expect(scene.countRequestedSceneChunks()).toBe(0);
  }
});
