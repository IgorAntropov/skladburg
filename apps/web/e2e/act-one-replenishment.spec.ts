import { DealStatus } from '@skladburg/contracts/deal/v1/deal';
import { VehicleCargoKind } from '@skladburg/contracts/fleet/v1/fleet';
import { TripStatus } from '@skladburg/contracts/logistics/v1/trip_records';
import { SafeDealPaymentStatus } from '@skladburg/contracts/payment/v1/payment';

import {
  DIRECTORY_ORGANIZATIONS,
  GOLDEN_APPLES,
  PERSONAS,
} from './fixtures/demoData.ts';
import { createStoreGraphicsPreferenceIfAbsentScript } from './fixtures/graphicsPreference.ts';
import { toSectionHash } from './fixtures/routes.ts';
import {
  expect,
  test,
} from './fixtures/test.ts';
import { createStoreSystemThemeScript } from './fixtures/themePreference.ts';
import { DESKTOP_VIEWPORT } from './fixtures/viewports.ts';
import { createAssistantRobot } from './robots/assistant-robot.ts';
import { createDealFolderRobot } from './robots/deal-folder-robot.ts';
import { createDealRobot } from './robots/deal-robot.ts';
import { createDemoTimeRobot } from './robots/demo-time-robot.ts';
import {
  fundAgreedExchangeTrip,
  MINUTE_MS,
  TRIP_ARRIVAL_ADVANCE_MS,
  TRIP_DEPARTURE_ADVANCE_MS,
} from './robots/exchange-trip-journey.ts';
import { createNavigationRobot } from './robots/navigation-robot.ts';
import { createPersonaRobot } from './robots/persona-robot.ts';
import { createTransportRobot } from './robots/transport-robot.ts';
import { CUSTOMER_WAREHOUSE_HASH } from './robots/warehouse-delivery-robot.ts';
import { createWarehouseRobot } from './robots/warehouse-robot.ts';
import {
  openTripPicking,
  scanDeliveredPallet,
  scanPutAwayCell,
  scanTripPallet,
  TRIP_ORIGIN_WAREHOUSE_ID,
} from './robots/warehouse-trip-handoff-robot.ts';

const PROPOSAL = 'warehouse-replenishment-proposal';
const DELIVERY_DATE = '2026-10-15';
const CARRIER_OFFER = /75\s000\s*₽/u;
const CARRIER_PAYOUT = /73\s875\s*₽/u;
const DAY_MS = 24 * 60 * MINUTE_MS;
const SUPPLIER_SCORES = { documents: '4', quality: '5', timeliness: '5' } as const;

test.use({ colorScheme: 'light', reducedMotion: 'reduce', viewport: DESKTOP_VIEWPORT });

test('takes the seeded Golden apples replenishment through picking, a cold trip, receipt and review', async ({ context, page }) => {
  test.setTimeout(120_000);
  await context.addInitScript({ content: createStoreGraphicsPreferenceIfAbsentScript('off') });
  const supplierPage = await context.newPage();
  const carrierPage = await context.newPage();
  const storePage = await context.newPage();
  const buyer = createDealRobot(page);
  const supplier = createDealRobot(supplierPage);
  const carrier = createTransportRobot(carrierPage);
  const buyerFolder = createDealFolderRobot(page);
  const navigation = createNavigationRobot(page);

  await page.goto('./demo/');
  await page.getByTestId('demo-open').click();
  await createPersonaRobot(page).openAsPersona(CUSTOMER_WAREHOUSE_HASH, PERSONAS.freshCustomer.id);
  await createAssistantRobot(page).dismissReplica('digest');
  await createWarehouseRobot(page).openStockForecast();
  await createPersonaRobot(supplierPage).openAsPersona(toSectionHash('deals'), PERSONAS.freshSupplier.id);
  await expect(supplierPage.getByTestId('deals-board')).toBeVisible();
  await createPersonaRobot(carrierPage).openAsPersona(toSectionHash('transport'), PERSONAS.freshCarrier.id);
  await expect(carrierPage.getByTestId('page-transport')).toBeVisible();
  await createPersonaRobot(storePage).openAsPersona(CUSTOMER_WAREHOUSE_HASH, PERSONAS.freshStorekeeper.id);
  await expect(storePage.getByTestId('warehouse-workspace')).toBeVisible();
  const { advanceClock } = createDemoTimeRobot(page);

  await page.getByTestId(`${PROPOSAL}-open`).click();
  const proposal = page.getByTestId(PROPOSAL);
  await expect(proposal).toHaveAttribute('data-state', 'ready');
  await expect(proposal).toContainText(GOLDEN_APPLES.name);
  await expect(proposal.getByTestId(`${PROPOSAL}-value-order`)).toHaveAttribute('data-value', '480000');
  await expect(proposal.getByTestId(`${PROPOSAL}-value-total`)).toHaveAttribute('data-value', '5796000');
  await expect(proposal.getByTestId(`${PROPOSAL}-value-arrival`)).toHaveAttribute('data-value', DELIVERY_DATE);
  await proposal.getByTestId(`${PROPOSAL}-approve`).click();
  const link = proposal.getByTestId(`${PROPOSAL}-deal`);
  await expect(link).toHaveAttribute('href', /^#\/deals\/[\da-f-]{36}$/u);
  const dealAddress = await link.getAttribute('href');
  if (dealAddress === null) {
    throw new Error('Missing replenishment deal');
  }
  await supplier.openReceivedNotification(dealAddress);
  await supplier.confirm(TRIP_ORIGIN_WAREHOUSE_ID, true);
  await link.click();
  await navigation.expectAddress(dealAddress);
  await buyer.expectStatus(DealStatus.AGREED);

  const { shipTrip, tripAddress } = await fundAgreedExchangeTrip({
    advanceClock,
    automaticOfferAmount: CARRIER_OFFER,
    carrierPage,
    date: DELIVERY_DATE,
    kind: VehicleCargoKind.TEMPERATURE_CONTROLLED,
    page,
    shipperSide: 'customer',
    supplierPage,
  });
  await buyerFolder.expectPayment(SafeDealPaymentStatus.BLOCKED);
  const picking = await openTripPicking(supplierPage);
  const { confirmPicking, confirmShipment, sscc } = await scanTripPallet(picking);
  await confirmPicking();
  await shipTrip(confirmShipment);
  expect(await createTransportRobot(page).openDealTrip()).toBe(tripAddress);
  await advanceClock(TRIP_DEPARTURE_ADVANCE_MS);
  await carrier.expectTripStatus(TripStatus.IN_TRANSIT);
  await carrier.expectTemperature(true);
  await advanceClock(TRIP_ARRIVAL_ADVANCE_MS);
  await carrier.expectTripStatus(TripStatus.ARRIVED);

  const receiving = storePage.getByTestId('warehouse-receiving-task');
  const waitingReason = receiving.getByTestId('warehouse-receiving-dock').getByTestId('yard-waiting-reason');
  await expect(waitingReason).toHaveAttribute('data-reason', 'WAITING_DOCUMENTS');
  const claim = receiving.getByTestId('warehouse-claim-receiving');
  await claim.click();
  await expect(claim).toHaveCount(0);
  const carrierTitle = carrierPage.getByTestId('transport-carrier-title-submit');
  await carrierTitle.click();
  await expect(carrierTitle).toHaveCount(0);
  await (await scanDeliveredPallet(receiving, sscc, true)).click();
  const placement = receiving.getByTestId('warehouse-placement');
  const cellCode = await scanPutAwayCell(placement);
  await placement.getByTestId('warehouse-place-unit').click();
  await expect(placement).toHaveCount(0);
  await expect(receiving.locator('li').filter({ hasText: sscc })).toContainText(cellCode);
  await receiving.getByTestId('warehouse-finish-receiving').click();

  await page.goBack();
  await navigation.expectAddress(dealAddress);
  await buyer.expectStatus(DealStatus.ACCEPTING);
  await page.getByTestId('deal-receipt-confirm').click();
  await buyerFolder.expectPayment(SafeDealPaymentStatus.TO_PAYOUT);
  await advanceClock(5 * MINUTE_MS);
  await buyer.expectStatus(DealStatus.CLOSED);
  await buyerFolder.expectPayment(SafeDealPaymentStatus.CLOSED);
  await carrier.expectTripStatus(TripStatus.CLOSED);
  await carrier.expectCarrierPayout(CARRIER_PAYOUT);

  const supplierId = DIRECTORY_ORGANIZATIONS.supplier1.id;
  await page.getByTestId(`deal-review-open-${supplierId}`).click();
  const review = page.getByTestId('deal-review-form');
  for (const [criterion, score] of Object.entries(SUPPLIER_SCORES)) {
    await review.getByTestId(`deal-review-rating-${criterion}`).locator('select').selectOption(score);
  }
  await review.getByTestId('deal-review-publish').click();
  const submitted = page.getByTestId(`deal-review-submitted-${supplierId}`);
  await expect(submitted.getByTestId('review-score-quality')).toHaveAttribute('data-value', SUPPLIER_SCORES.quality);
});

test('advances the shared demo clock from a narrow screen and keeps the new date after reload', async ({ context, page }, testInfo) => {
  await page.setViewportSize({ height: 640, width: 320 });
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.addInitScript({ content: createStoreSystemThemeScript() });
  const otherPage = await context.newPage();
  const currentClock = createDemoTimeRobot(page);
  const otherClock = createDemoTimeRobot(otherPage);
  const otherPersona = createPersonaRobot(otherPage);
  const profile = page.getByTestId('profile-button');
  const panel = page.getByTestId('demo-time-panel');

  await otherPersona.openAsPersona(toSectionHash('deals'), PERSONAS.freshSupplier.id);
  const otherInitialTimeMs = await otherClock.readClock();
  await createPersonaRobot(page).openAsPersona(toSectionHash('network'), PERSONAS.freshCustomer.id);
  const initialTimeMs = await currentClock.readClock();
  expect(Math.abs(initialTimeMs - otherInitialTimeMs)).toBeLessThanOrEqual(MINUTE_MS);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await profile.press('Enter');
  await page.getByTestId('profile-menu-demo-time').press('Enter');
  const step = panel.getByTestId('demo-time-advance-24-hours');
  await expect(step).toBeInViewport();
  await panel.screenshot({ path: testInfo.outputPath('demo-time-320.png') });
  await step.press('Enter');
  await currentClock.expectClockAtLeast(initialTimeMs + DAY_MS);
  await otherClock.expectClockAtLeast(otherInitialTimeMs + DAY_MS);
  expect(await currentClock.readClock()).toBeLessThan(initialTimeMs + DAY_MS + 2 * MINUTE_MS);
  await otherPersona.expectCurrentPersona(PERSONAS.freshSupplier);
  await expect(step).toBeEnabled();
  await step.press('Escape');
  await expect(panel).toBeHidden();
  await expect(profile).toBeFocused();

  await otherPage.close();
  await page.reload();
  await currentClock.expectClockAtLeast(initialTimeMs + DAY_MS);
});
