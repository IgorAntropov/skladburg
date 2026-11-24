import type { Locator } from '@playwright/test';

import { DealStatus } from '@skladburg/contracts/deal/v1/deal';

import { expectNoAxeViolations } from './fixtures/axe.ts';
import {
  DIRECTORY_ORGANIZATIONS,
  PERSONAS,
} from './fixtures/demoData.ts';
import { createStoreGraphicsPreferenceIfAbsentScript } from './fixtures/graphicsPreference.ts';
import {
  toObjectHash,
  toOrganizationRoute,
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
import { createPersonaRobot } from './robots/persona-robot.ts';
import { createSceneRobot } from './robots/scene-robot.ts';
import { createTopBarRobot } from './robots/top-bar-robot.ts';

const CLOSED_DEAL_ADDRESS = '#/deals/d4000000-0000-4000-8000-000000000001';
const SUPPLIER = DIRECTORY_ORGANIZATIONS.supplier6;
const SUPPLIER_SCORES = { documents: '3', quality: '5', timeliness: '4' } as const;

const expectScores = async (review: Locator): Promise<void> => {
  for (const [criterion, score] of Object.entries(SUPPLIER_SCORES)) {
    await expect(review.getByTestId(`review-score-${criterion}`)).toHaveAttribute('data-value', score);
  }
};

test('publishes a closed deal review to another organization and restores the submitted scores after reload', async (
  { browserName, context, page }, testInfo,
) => {
  const isWebKit = browserName === 'webkit';
  const theme = isWebKit ? 'dark' : 'light';
  const viewport = isWebKit ? PHONE_VIEWPORT : DESKTOP_VIEWPORT;
  await context.addInitScript({ content: createStoreGraphicsPreferenceIfAbsentScript('off') });
  await context.addInitScript({ content: createStoreSystemThemeScript() });

  const viewer = await context.newPage();
  for (const tab of [page, viewer]) {
    await tab.setViewportSize(viewport);
    await tab.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  }

  const viewerPersona = createPersonaRobot(viewer);
  await viewerPersona.openAsPersona(CLOSED_DEAL_ADDRESS, PERSONAS.constructionCustomer.id);
  await createDealRobot(viewer).expectUnavailable();
  await viewerPersona.openAsPersona(toObjectHash(toOrganizationRoute(SUPPLIER.id)), PERSONAS.constructionCustomer.id);
  const publicReviews = viewer.getByTestId('organization-reviews');
  await expect(publicReviews.getByTestId('organization-reviews-empty')).toBeVisible();

  await createPersonaRobot(page).openAsPersona(CLOSED_DEAL_ADDRESS, PERSONAS.freshCustomer.id);
  await createDealRobot(page).expectStatus(DealStatus.CLOSED);
  await createTopBarRobot(page).expectDocumentTheme(theme);
  await createAssistantRobot(page).dismissReplica('digest');
  const dealReviews = page.getByTestId('deal-reviews');
  const openReview = dealReviews.getByTestId(`deal-review-open-${SUPPLIER.id}`);
  await expect(openReview).toBeEnabled();
  await openReview.press('Enter');

  const form = page.getByTestId('deal-review-form');
  for (const [criterion, score] of Object.entries(SUPPLIER_SCORES)) {
    await form.getByTestId(`deal-review-rating-${criterion}`).locator('select').selectOption(score);
  }
  await expectNoAxeViolations(page, '[data-testid="deal-review-form"]');
  await form.screenshot({ path: testInfo.outputPath(`deal-review-form-${theme}.png`) });
  await form.getByTestId('deal-review-publish').press('Enter');

  const submittedReview = dealReviews.getByTestId(`deal-review-submitted-${SUPPLIER.id}`);
  await expectScores(submittedReview);
  await expect(submittedReview.getByTestId('deal-review-published-status')).toBeFocused();
  const publicReview = publicReviews.getByTestId('organization-review-item');
  await expect(publicReview).toHaveCount(1);
  await expectScores(publicReview);
  await publicReview.screenshot({ path: testInfo.outputPath(`organization-review-${theme}.png`) });
  await createSceneRobot(viewer).expectNoCanvas();

  await viewer.close();
  await page.reload();
  await createDealRobot(page).expectStatus(DealStatus.CLOSED);
  await expectScores(submittedReview);
  await expect(openReview).toHaveCount(0);
  await createSceneRobot(page).expectNoCanvas();
});
