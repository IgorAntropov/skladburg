import type {
  Locator,
  Page,
} from '@playwright/test';

import { DealStatus } from '@skladburg/contracts/deal/v1/deal';

import { expectNoAxeViolations } from './fixtures/axe.ts';
import {
  GOLDEN_APPLES,
  OWN_NETWORK_SITES,
  PERSONAS,
} from './fixtures/demoData.ts';
import { freezeEngineClock } from './fixtures/engineClock.ts';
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
import { createDealRobot } from './robots/deal-robot.ts';
import { createNotificationRobot } from './robots/notification-robot.ts';
import { createPersonaRobot } from './robots/persona-robot.ts';
import { createWarehouseRobot } from './robots/warehouse-robot.ts';
import { TRIP_ORIGIN_WAREHOUSE_ID } from './robots/warehouse-trip-handoff-robot.ts';

const WAREHOUSE_HASH = toObjectHash(toWarehouseRoute(OWN_NETWORK_SITES[0].id));
const POLICY_ID = 'warehouse-supply-policy';
const AUTO_APPROVAL_ID = `${POLICY_ID}-auto-approval`;
const PROPOSAL_ID = 'warehouse-replenishment-proposal';
const DEAL_HASH = /^#\/deals\/[\da-f-]{36}$/u;
const ONE_WORLD_MINUTE = 60_000;

const openStockAsBuyer = async (page: Page): Promise<void> => {
  await createPersonaRobot(page).openAsPersona(WAREHOUSE_HASH, PERSONAS.freshCustomer.id);
  await createAssistantRobot(page).dismissReplica('digest');
  await createWarehouseRobot(page).openStockForecast();
};

const openPolicy = async (page: Page): Promise<Locator> => {
  await page.getByTestId(`${POLICY_ID}-open`).click();
  return page.getByTestId(POLICY_ID);
};

const savePolicy = async (policy: Locator, limit: string): Promise<void> => {
  await policy.getByTestId(`${POLICY_ID}-edit`).click();
  await policy.getByTestId(`${POLICY_ID}-target`).locator('input').fill('6');
  await policy.getByTestId(`${POLICY_ID}-safety`).locator('input').fill('1');
  await policy.getByTestId(`${POLICY_ID}-budget`).locator('input').fill('60000');
  await policy.getByTestId(`${POLICY_ID}-limit`).locator('input').fill(limit);
  await policy.getByTestId(`${POLICY_ID}-save`).click();
  await expect(policy.getByTestId(`${POLICY_ID}-saved`)).toBeVisible();
};

const openProposal = async (page: Page): Promise<Locator> => {
  await page.getByTestId(`${PROPOSAL_ID}-open`).click();
  return page.getByTestId(PROPOSAL_ID);
};

const expectReady = async (proposal: Locator): Promise<void> => {
  await expect(proposal).toHaveAttribute('data-state', 'ready');
  await expect(proposal.getByTestId(`${PROPOSAL_ID}-value-order`)).toHaveAttribute('data-value', '480000');
  await expect(proposal.getByTestId(`${PROPOSAL_ID}-value-total`)).toHaveAttribute('data-value', '5796000');
};

test('sends one replenishment order at the exact enabled limit', async ({ browserName, context, page }, testInfo) => {
  await context.addInitScript({ content: createStoreGraphicsPreferenceIfAbsentScript('off') });
  await context.addInitScript({ content: createStoreSystemThemeScript() });
  const colleague = await context.newPage();
  const supplierPage = await context.newPage();
  const isNarrow = browserName === 'webkit';
  const colorScheme = isNarrow ? 'dark' : 'light';
  for (const tab of [page, colleague, supplierPage]) {
    await tab.setViewportSize(isNarrow ? PHONE_VIEWPORT : DESKTOP_VIEWPORT);
    await tab.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
  }

  await openStockAsBuyer(page);
  await openStockAsBuyer(colleague);
  await createPersonaRobot(supplierPage).openAsPersona(toSectionHash('deals'), PERSONAS.freshSupplier.id);
  await expect(supplierPage.getByTestId('deals-board')).toBeVisible();
  const advance = await freezeEngineClock(page, colleague, supplierPage);
  const policy = await openPolicy(page);
  await savePolicy(policy, '57960');
  const otherPolicy = await openPolicy(colleague);
  await expect(policy.getByTestId(AUTO_APPROVAL_ID)).toHaveAttribute('data-state', 'off');
  await expect(otherPolicy.getByTestId(AUTO_APPROVAL_ID)).toHaveAttribute('data-state', 'off');

  await policy.getByTestId(`${AUTO_APPROVAL_ID}-toggle`).press('Enter');
  await expect(policy.getByTestId(AUTO_APPROVAL_ID)).toHaveAttribute('data-state', 'enabled');
  await expect(policy.getByTestId(`${AUTO_APPROVAL_ID}-heading`)).toBeFocused();
  await expect(otherPolicy.getByTestId(AUTO_APPROVAL_ID)).toHaveAttribute('data-state', 'enabled');
  await expectNoAxeViolations(page, `[data-testid="${POLICY_ID}"]`);
  await policy.getByTestId(`${POLICY_ID}-close`).click();
  await otherPolicy.getByTestId(`${POLICY_ID}-close`).click();
  const proposal = await openProposal(page);
  const otherProposal = await openProposal(colleague);
  await expectReady(proposal);
  await expectReady(otherProposal);

  await advance(ONE_WORLD_MINUTE);
  await expect(proposal).toHaveAttribute('data-state', 'order-pending');
  await expect(proposal.getByTestId(`${PROPOSAL_ID}-auto-approved`)).toBeVisible();
  const dealLink = proposal.getByTestId(`${PROPOSAL_ID}-deal`);
  await expect(dealLink).toHaveAttribute('href', DEAL_HASH);
  const dealHash = (await dealLink.getAttribute('href')) ?? '';
  await expect(otherProposal.getByTestId(`${PROPOSAL_ID}-deal`)).toHaveAttribute('href', dealHash);
  await proposal.screenshot({ path: testInfo.outputPath(`replenishment-auto-approved-${colorScheme}.png`) });

  await advance(ONE_WORLD_MINUTE);
  await page.reload();
  await createWarehouseRobot(page).openStockForecast();
  await openProposal(page);
  await expect(dealLink).toHaveAttribute('href', dealHash);
  await expect(proposal.getByTestId(`${PROPOSAL_ID}-auto-approved`)).toBeVisible();
  const supplier = createDealRobot(supplierPage);
  await supplier.expectInMyQueue(dealHash);
  const rows = supplierPage.getByTestId('deals-group-mine').getByTestId('deal-row').filter({ hasText: GOLDEN_APPLES.name });
  await expect(rows).toHaveCount(1);
  await supplier.openReceivedNotification(dealHash);
  await supplier.expectStatus(DealStatus.SUBMITTED);
  const notices = createNotificationRobot(supplierPage);
  await notices.open();
  const notice = supplierPage.getByTestId('notification-center-link-open').and(supplierPage.locator(`[href="${dealHash}"]`));
  await expect(notice).toHaveCount(1);
  await notices.close();
  await supplier.confirm(TRIP_ORIGIN_WAREHOUSE_ID, true);
  await supplier.expectStatus(DealStatus.AGREED);
});

test('keeps approval manual one kopeck above the limit and after editing the enabled policy', async ({ page }) => {
  await openStockAsBuyer(page);
  const advance = await freezeEngineClock(page);
  const policy = await openPolicy(page);
  await savePolicy(policy, '57959,99');
  const status = policy.getByTestId(AUTO_APPROVAL_ID);
  await policy.getByTestId(`${AUTO_APPROVAL_ID}-toggle`).click();
  await expect(status).toHaveAttribute('data-state', 'enabled');

  await advance(ONE_WORLD_MINUTE);
  const notices = createNotificationRobot(page);
  await notices.open();
  await expect(page.getByTestId('notification-center-link-replenishment')).toHaveCount(1);
  await notices.close();
  const proposal = await openProposal(page);
  await expectReady(proposal);
  await expect(proposal.getByTestId(`${PROPOSAL_ID}-approve`)).toBeEnabled();

  await savePolicy(policy, '57960');
  await expect(status).toHaveAttribute('data-state', 'reauthorization-required');
  await policy.getByTestId(`${AUTO_APPROVAL_ID}-toggle`).click();
  await expect(status).toHaveAttribute('data-state', 'enabled');
  await policy.getByTestId(`${AUTO_APPROVAL_ID}-toggle`).click();
  await expect(status).toHaveAttribute('data-state', 'off');
  await advance(ONE_WORLD_MINUTE);

  await expectReady(proposal);
  await proposal.getByTestId(`${PROPOSAL_ID}-approve`).click();
  await expect(proposal).toHaveAttribute('data-state', 'order-pending');
  await expect(proposal.getByTestId(`${PROPOSAL_ID}-auto-approved`)).toHaveCount(0);
});
