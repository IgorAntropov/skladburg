import type {
  Locator,
  Page,
} from '@playwright/test';

import { DealStatus } from '@skladburg/contracts/deal/v1/deal';

import { expectNoAxeViolations } from './fixtures/axe.ts';
import {
  FOREIGN_NETWORK_SITE,
  GOLDEN_APPLES,
  OWN_NETWORK_SITES,
  PERSONAS,
} from './fixtures/demoData.ts';
import { freezeEngineClock } from './fixtures/engineClock.ts';
import { createStoreGraphicsPreferenceIfAbsentScript } from './fixtures/graphicsPreference.ts';
import {
  toObjectHash,
  toSectionHash,
  toSiteRoute,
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
import { createNavigationRobot } from './robots/navigation-robot.ts';
import { createNetworkRobot } from './robots/network-robot.ts';
import { createNotificationRobot } from './robots/notification-robot.ts';
import { createPersonaRobot } from './robots/persona-robot.ts';
import { createSceneRobot } from './robots/scene-robot.ts';
import { createTopBarRobot } from './robots/top-bar-robot.ts';
import { createWarehouseRobot } from './robots/warehouse-robot.ts';
import {
  readWorkerRequestGate,
  releaseWorkerRequest,
  setupWorkerRequestGate,
} from './robots/worker-request-gate.ts';

const SITE = OWN_NETWORK_SITES[0];
const WAREHOUSE_HASH = toObjectHash(toWarehouseRoute(SITE.id));
const PROPOSAL_HASH = `${WAREHOUSE_HASH}/replenishment/8e000006-0000-4000-8000-000000000001`;
const POLICY_TEST_ID = 'warehouse-supply-policy';
const PROPOSAL_TEST_ID = 'warehouse-replenishment-proposal';
const APPROVE_METHOD = '/wms.v1.ReplenishmentProposalService/ApproveReplenishmentProposal';
const DEAL_HASH = /^#\/deals\/[\da-f-]{36}$/u;
const NOTIFICATION_INTERVAL_MS = 60_000;

const savePolicy = async (page: Page): Promise<void> => {
  await createWarehouseRobot(page).openStockForecast();
  await page.getByTestId(`${POLICY_TEST_ID}-open`).click();
  const policy = page.getByTestId(POLICY_TEST_ID);
  await policy.getByTestId(`${POLICY_TEST_ID}-edit`).click();
  await policy.getByTestId(`${POLICY_TEST_ID}-target`).locator('input').fill('6');
  await policy.getByTestId(`${POLICY_TEST_ID}-safety`).locator('input').fill('1');
  await policy.getByTestId(`${POLICY_TEST_ID}-budget`).locator('input').fill('57960');
  await policy.getByTestId(`${POLICY_TEST_ID}-save`).click();
  await expect(policy.getByTestId(`${POLICY_TEST_ID}-saved`)).toBeVisible();
  await policy.getByTestId(`${POLICY_TEST_ID}-close`).click();
};

const expectReady = async (proposal: Locator): Promise<void> => {
  await expect(proposal).toHaveAttribute('data-state', 'ready');
  await expect(proposal).toContainText(GOLDEN_APPLES.name);
  await expect(proposal.getByTestId(`${PROPOSAL_TEST_ID}-value-order`)).toHaveAttribute('data-value', '480000');
  await expect(proposal.getByTestId(`${PROPOSAL_TEST_ID}-value-total`)).toHaveAttribute('data-value', '5796000');
  await expect(proposal.getByTestId(`${PROPOSAL_TEST_ID}-value-arrival`)).toHaveAttribute('data-value', '2026-10-15');
};

test('approves replenishment once and confirms the same deal as the supplier', async ({ browserName, context, page }, testInfo) => {
  const isNarrow = browserName === 'webkit';
  const theme = isNarrow ? 'dark' : 'light';
  await context.addInitScript({ content: createStoreGraphicsPreferenceIfAbsentScript('off') });
  await context.addInitScript({ content: createStoreSystemThemeScript() });
  const colleague = await context.newPage();
  const supplierPage = await context.newPage();
  await setupWorkerRequestGate(colleague, APPROVE_METHOD);
  const tabs = [page, colleague, supplierPage];
  const scenes = tabs.map(createSceneRobot);
  for (const scene of scenes) {
    scene.watchSceneChunkRequests();
  }
  for (const tab of tabs) {
    await tab.setViewportSize(isNarrow ? PHONE_VIEWPORT : DESKTOP_VIEWPORT);
    await tab.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  }

  const buyerAssistant = createAssistantRobot(page);
  const colleagueAssistant = createAssistantRobot(colleague);
  const buyerNavigation = createNavigationRobot(page);
  const colleagueNavigation = createNavigationRobot(colleague);
  const notifications = createNotificationRobot(page);
  const colleaguePersona = createPersonaRobot(colleague);
  const network = createNetworkRobot(page);
  const supplier = createDealRobot(supplierPage);
  const proposal = page.getByTestId(PROPOSAL_TEST_ID);
  const colleagueProposal = colleague.getByTestId(PROPOSAL_TEST_ID);

  await createPersonaRobot(page).openAsPersona(toObjectHash(toSiteRoute(SITE.id)), PERSONAS.freshCustomer.id);
  await buyerAssistant.dismissReplica('digest');
  await createTopBarRobot(page).expectDocumentTheme(theme);
  await network.expectSiteInspector(SITE);
  await expect(page.getByTestId('network-inspector-stock-coverage')).toHaveAttribute('data-value', '200');
  if (!isNarrow) {
    await expect(page.getByTestId('network-map-stock-coverage')).toHaveAttribute('data-value', '200');
  }
  await page.screenshot({ path: testInfo.outputPath(`warehouse-replenishment-coverage-${theme}.png`) });
  await network.openWarehouse();
  await savePolicy(page);

  await colleaguePersona.openAsPersona(WAREHOUSE_HASH, PERSONAS.freshCustomer.id);
  await colleagueAssistant.dismissReplica('digest');
  await createPersonaRobot(supplierPage).openAsPersona(toSectionHash('deals'), PERSONAS.freshSupplier.id);
  await expect(supplierPage.getByTestId('deals-board')).toBeVisible();
  const advance = await freezeEngineClock(page, colleague, supplierPage);
  await advance(NOTIFICATION_INTERVAL_MS);

  const centerLink = page.getByTestId('notification-center-link-replenishment');
  const replicaLink = colleague.getByTestId('assistant-replica-link-replenishment');
  await expect(replicaLink).toHaveAttribute('href', PROPOSAL_HASH);
  await colleagueAssistant.openReplicaLink('replenishment');
  await colleagueNavigation.expectAddress(PROPOSAL_HASH);
  await expectReady(colleagueProposal);

  await notifications.open();
  await expect(centerLink).toHaveCount(1);
  await expect(centerLink).toHaveAttribute('href', PROPOSAL_HASH);
  await notifications.openLink(notifications.getRowWithData().filter({ has: centerLink }), 'replenishment');
  await buyerNavigation.expectAddress(PROPOSAL_HASH);
  await expectReady(proposal);
  await expectNoAxeViolations(page, `[data-testid="${PROPOSAL_TEST_ID}"]`);

  const gate = await readWorkerRequestGate(colleague);
  await colleagueProposal.getByTestId(`${PROPOSAL_TEST_ID}-approve`).click();
  await expect.poll(() => gate.evaluate(state => state.send !== undefined)).toBe(true);
  await proposal.getByTestId(`${PROPOSAL_TEST_ID}-approve`).click();
  await expect(proposal).toHaveAttribute('data-state', 'order-pending');
  const buyerDeal = proposal.getByTestId(`${PROPOSAL_TEST_ID}-deal`);
  await expect(buyerDeal).toHaveAttribute('href', DEAL_HASH);
  const dealHash = (await buyerDeal.getAttribute('href')) ?? '';

  await releaseWorkerRequest(gate);
  await expect.poll(() => gate.evaluate(state => state.status)).toBe(200);
  await expect.poll(() => gate.evaluate(state => state.attempts)).toBe(1);
  const colleagueDeal = colleagueProposal.getByTestId(`${PROPOSAL_TEST_ID}-deal`);
  await expect(colleagueProposal).toHaveAttribute('data-state', 'order-pending');
  await expect(colleagueDeal).toHaveAttribute('href', dealHash);
  await proposal.screenshot({ path: testInfo.outputPath(`warehouse-replenishment-approved-${theme}.png`) });

  await advance(NOTIFICATION_INTERVAL_MS);
  await colleague.reload();
  await expect(colleagueDeal).toHaveAttribute('href', dealHash);
  const colleagueNotices = createNotificationRobot(colleague);
  await colleagueNotices.open();
  await expect(colleague.getByTestId('notification-center-link-replenishment')).toHaveCount(1);
  await colleagueNotices.close();

  await supplier.expectInMyQueue(dealHash);
  const supplierRows = supplierPage.getByTestId('deals-group-mine').getByTestId('deal-row').filter({ hasText: GOLDEN_APPLES.name });
  await expect(supplierRows).toHaveCount(1);
  await supplier.openReceivedNotification(dealHash);
  await supplier.expectStatus(DealStatus.SUBMITTED);
  const supplierNotices = createNotificationRobot(supplierPage);
  await supplierNotices.open();
  await expect(supplierPage.getByTestId('notification-center-link-open').and(supplierPage.locator(`[href="${dealHash}"]`))).toHaveCount(1);
  await supplierNotices.close();
  await supplier.confirm(FOREIGN_NETWORK_SITE.id, true);
  await supplier.expectStatus(DealStatus.AGREED);
  await buyerDeal.click();
  await buyerNavigation.expectAddress(dealHash);
  await createDealRobot(page).expectStatus(DealStatus.AGREED);

  await colleaguePersona.selectPersona(PERSONAS.constructionCustomer);
  await expect(colleague.getByTestId('warehouse-object-unavailable')).toBeVisible();
  await expect(colleagueProposal).toHaveCount(0);
  await expect(colleagueDeal).toHaveCount(0);
  for (const scene of scenes) {
    await scene.expectNoCanvas();
    expect(scene.countRequestedSceneChunks()).toBe(0);
  }
});
