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
const PROPOSAL_TEST_ID = 'warehouse-replenishment-proposal';
const QUOTE = {
  'arrival': '2026-10-15',
  'available': '240000',
  'delivery': '1524000',
  'goods': '4272000',
  'incoming': '0',
  'lead': '3',
  'minimum': '480000',
  'needed': '480000',
  'order': '480000',
  'position': '240000',
  'reorder-point': '480000',
  'step': '480000',
  'target': '720000',
  'total': '5796000',
} as const;

const openForecast = async (page: Page): Promise<void> => {
  await createWarehouseRobot(page).openStockForecast();
  await expect(page.getByTestId('warehouse-stock-forecast')).toContainText(GOLDEN_APPLES.name);
};

const openProposal = async (page: Page): Promise<Locator> => {
  await page.getByTestId(`${PROPOSAL_TEST_ID}-open`).click();
  const proposal = page.getByTestId(PROPOSAL_TEST_ID);
  await expect(proposal).toBeVisible();
  return proposal;
};

const editPolicy = async (page: Page): Promise<Locator> => {
  await page.getByTestId(`${POLICY_TEST_ID}-open`).click();
  const policy = page.getByTestId(POLICY_TEST_ID);
  await policy.getByTestId(`${POLICY_TEST_ID}-edit`).click();
  await expect(policy.getByTestId(`${POLICY_TEST_ID}-form`)).toBeVisible();
  return policy;
};

const savePolicyBudget = async (policy: Locator, budgetRubles: string): Promise<void> => {
  await policy.getByTestId(`${POLICY_TEST_ID}-budget`).locator('input').fill(budgetRubles);
  await policy.getByTestId(`${POLICY_TEST_ID}-save`).click();
  await expect(policy.getByTestId(`${POLICY_TEST_ID}-form`)).toHaveCount(0);
  await policy.getByTestId(`${POLICY_TEST_ID}-close`).click();
};

const proposalValue = (proposal: Locator, metric: string): Locator => proposal.getByTestId(`${PROPOSAL_TEST_ID}-value-${metric}`);

const expectQuote = async (proposal: Locator, budgetMinor: string): Promise<void> => {
  await expect(proposal).toHaveAttribute('data-source', 'product-link');
  for (const [metric, expected] of Object.entries(QUOTE)) {
    await expect(proposalValue(proposal, metric)).toHaveAttribute('data-value', expected);
  }
  await expect(proposalValue(proposal, 'budget')).toHaveAttribute('data-value', budgetMinor);
  await expect(proposalValue(proposal, 'supplier')).toContainText(DIRECTORY_ORGANIZATIONS.supplier1.name);
  await expect(proposal.getByTestId(`${PROPOSAL_TEST_ID}-warning-shortage-before-arrival`)).toBeVisible();
};

test('calculates a replenishment quote and refreshes it when the budget changes', async ({ browserName, context, page }, testInfo) => {
  const theme = browserName === 'webkit' ? 'dark' : 'light';
  const viewport = browserName === 'webkit' ? PHONE_VIEWPORT : DESKTOP_VIEWPORT;
  await context.addInitScript({ content: createStoreGraphicsPreferenceIfAbsentScript('off') });
  await context.addInitScript({ content: createStoreSystemThemeScript() });
  const colleague = await context.newPage();
  const tabs = [page, colleague];
  const scenes = tabs.map(createSceneRobot);
  for (const scene of scenes) {
    scene.watchSceneChunkRequests();
  }
  for (const tab of tabs) {
    await tab.setViewportSize(viewport);
    await tab.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  }

  await createPersonaRobot(page).openAsPersona(WAREHOUSE_HASH, PERSONAS.freshCustomer.id);
  await createAssistantRobot(page).dismissReplica('digest');
  await createTopBarRobot(page).expectDocumentTheme(theme);
  await openForecast(page);
  const proposal = await openProposal(page);
  await expect(proposal).toHaveAttribute('data-state', 'no-policy');
  const closeProposal = proposal.getByTestId(`${PROPOSAL_TEST_ID}-close`);
  await closeProposal.click();

  const policy = await editPolicy(page);
  await policy.getByTestId(`${POLICY_TEST_ID}-target`).locator('input').fill('6');
  await policy.getByTestId(`${POLICY_TEST_ID}-safety`).locator('input').fill('1');
  await expect(policy.getByTestId(`${POLICY_TEST_ID}-supplier`).locator('select')).toHaveValue('');
  await expect(policy.getByTestId(`${POLICY_TEST_ID}-carrier`).locator('select')).toHaveValue('');
  await savePolicyBudget(policy, '57960');
  await openProposal(page);
  await expect(proposal).toHaveAttribute('data-state', 'ready');
  await expectQuote(proposal, '5796000');
  await expect(proposal).toHaveAttribute('data-token', /\S+/u);
  const originalToken = (await proposal.getAttribute('data-token')) ?? '';
  await expectNoAxeViolations(page, `[data-testid="${PROPOSAL_TEST_ID}"]`);
  await proposal.screenshot({ path: testInfo.outputPath(`warehouse-replenishment-proposal-ready-${theme}.png`) });

  const colleaguePersona = createPersonaRobot(colleague);
  await colleaguePersona.openAsPersona(WAREHOUSE_HASH, PERSONAS.freshCustomer.id);
  await createAssistantRobot(colleague).dismissReplica('digest');
  await openForecast(colleague);
  const colleagueProposal = await openProposal(colleague);
  await expect(colleagueProposal).toHaveAttribute('data-state', 'ready');
  await expect(colleagueProposal).toHaveAttribute('data-token', originalToken);
  await expectQuote(colleagueProposal, '5796000');

  await page.reload();
  await openForecast(page);
  await openProposal(page);
  await expect(proposal).toHaveAttribute('data-state', 'ready');
  await expect(proposal).toHaveAttribute('data-token', originalToken);
  await expectQuote(proposal, '5796000');

  await closeProposal.click();
  await savePolicyBudget(await editPolicy(page), '57959');
  await expect(colleagueProposal).toHaveAttribute('data-state', 'budget-exceeded');
  await openProposal(page);
  for (const panel of [proposal, colleagueProposal]) {
    await expect(panel).toHaveAttribute('data-state', 'budget-exceeded');
    await expect(panel).not.toHaveAttribute('data-token', /\S+/u);
    await expectQuote(panel, '5795900');
  }
  await colleagueProposal.screenshot({ path: testInfo.outputPath(`warehouse-replenishment-proposal-budget-${theme}.png`) });

  await colleaguePersona.selectPersona(PERSONAS.constructionCustomer);
  await expect(colleague.getByTestId('warehouse-object-unavailable')).toBeVisible();
  await expect(colleague.getByTestId(`${PROPOSAL_TEST_ID}-open`)).toHaveCount(0);
  await expect(colleagueProposal).toHaveCount(0);
  for (const scene of scenes) {
    await scene.expectNoCanvas();
    expect(scene.countRequestedSceneChunks()).toBe(0);
  }
});
