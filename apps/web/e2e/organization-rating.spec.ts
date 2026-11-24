import { DealStatus } from '@skladburg/contracts/deal/v1/deal';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import { RatingMetricKind } from '@skladburg/contracts/reputation/v1/organization_rating';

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
const REVIEWED_SUPPLIER = DIRECTORY_ORGANIZATIONS.supplier6;
const RATED_SUPPLIER = DIRECTORY_ORGANIZATIONS.supplier2;
const OWN_SUPPLIER = DIRECTORY_ORGANIZATIONS.supplier1;
const SUPPLIER_SCORES = { documents: '3', quality: '5', timeliness: '4' } as const;
const SUPPLIER_RATING_TEST_ID = `profile-rating-${String(ProfileKind.SUPPLIER)}`;

test('explains a rated supplier, updates the review sample between tabs and opens the history of the acting company', async (
  { browserName, context, page },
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
  await viewerPersona.openAsPersona(toObjectHash(toOrganizationRoute(RATED_SUPPLIER.id)), PERSONAS.constructionCustomer.id);
  await createTopBarRobot(viewer).expectDocumentTheme(theme);
  const rating = viewer.getByTestId('organization-rating');
  const profileRating = rating.getByTestId(SUPPLIER_RATING_TEST_ID);
  const score = profileRating.getByTestId('profile-rating-score');
  const responseMetric = profileRating.getByTestId(`profile-rating-metric-${String(RatingMetricKind.RESPONSE_WITHIN_DAY)}`);
  await expect(responseMetric).toHaveAttribute('data-sample-count', '3');
  await expect(score).toHaveAttribute('data-value', '10000');
  const formula = rating.getByTestId('organization-rating-formula');
  await formula.locator('summary').press('Enter');
  await expect(formula).toHaveAttribute('open');
  await expect(rating.getByTestId('organization-rating-history-open')).toHaveCount(0);
  await expectNoAxeViolations(viewer, '[data-testid="organization-rating"]');

  await viewerPersona.openAsPersona(toObjectHash(toOrganizationRoute(REVIEWED_SUPPLIER.id)), PERSONAS.constructionCustomer.id);
  const reviewsMetric = profileRating.getByTestId(`profile-rating-metric-${String(RatingMetricKind.REVIEWS)}`);
  await expect(reviewsMetric).toHaveAttribute('data-sample-count', '0');
  await expect(reviewsMetric).not.toHaveAttribute('data-value');
  await expect(score).not.toHaveAttribute('data-value');

  const reviewerPersona = createPersonaRobot(page);
  await reviewerPersona.openAsPersona(CLOSED_DEAL_ADDRESS, PERSONAS.freshCustomer.id);
  await createDealRobot(page).expectStatus(DealStatus.CLOSED);
  await createAssistantRobot(page).dismissReplica('digest');
  const dealReviews = page.getByTestId('deal-reviews');
  await dealReviews.getByTestId(`deal-review-open-${REVIEWED_SUPPLIER.id}`).press('Enter');
  const form = page.getByTestId('deal-review-form');
  for (const [criterion, score] of Object.entries(SUPPLIER_SCORES)) {
    await form.getByTestId(`deal-review-rating-${criterion}`).locator('select').selectOption(score);
  }
  await form.getByTestId('deal-review-publish').press('Enter');
  await expect(dealReviews.getByTestId(`deal-review-submitted-${REVIEWED_SUPPLIER.id}`)).toBeVisible();
  await expect(reviewsMetric).toHaveAttribute('data-sample-count', '1');
  await expect(reviewsMetric).toHaveAttribute('data-value', '7500');
  await expect(score).not.toHaveAttribute('data-value');
  await createSceneRobot(viewer).expectNoCanvas();

  await page.goto(`./${toObjectHash(toOrganizationRoute(OWN_SUPPLIER.id))}`);
  await reviewerPersona.selectPersona(PERSONAS.freshSupplier);
  const ownRating = page.getByTestId('organization-rating');
  const historyButton = ownRating.getByTestId('organization-rating-history-open');
  await historyButton.press('Enter');
  const history = ownRating.getByTestId('organization-rating-history');
  await expect(history.getByTestId('organization-rating-history-item').first()).toBeVisible();

  await reviewerPersona.selectPersona(PERSONAS.constructionCustomer);
  await expect(ownRating.getByTestId(SUPPLIER_RATING_TEST_ID)).toBeVisible();
  await expect(historyButton).toHaveCount(0);
  await expect(history).toHaveCount(0);
  await createSceneRobot(page).expectNoCanvas();
  await viewer.close();
});
