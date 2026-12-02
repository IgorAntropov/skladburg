import type {
  Locator,
  Page,
} from '@playwright/test';
import type { TripStatus } from '@skladburg/contracts/logistics/v1/trip_records';

import { expect } from '@playwright/test';

import { createNavigationRobot } from './navigation-robot.ts';
import { createNetworkRobot } from './network-robot.ts';

interface NetworkTripsRobotValue {
  closeTripProgress: (tripAddress: string) => Promise<void>;
  expectNoTrips: () => Promise<void>;
  expectStatus: (tripAddress: string, status: TripStatus) => Promise<void>;
  expectVehicle: (tripAddress: string, carrierName: string, registrationNumber: string) => Promise<void>;
  openFromApp: () => Promise<void>;
  openTrip: (tripAddress: string) => Promise<void>;
  selectTrip: (tripAddress: string) => Promise<void>;
}

export const createNetworkTripsRobot = (page: Page): NetworkTripsRobotValue => {
  const navigation = createNavigationRobot(page);
  const networkRobot = createNetworkRobot(page);
  const network = page.getByTestId('page-network');
  const rows = network.getByTestId('network-trip-row');
  const progress = network.getByTestId('network-trip-progress').filter({ visible: true });
  const getTripLink = (tripAddress: string): Locator => page.getByTestId('network-trip-row').and(page.locator(`[href="${tripAddress}"]`));
  const getRow = (tripAddress: string): Locator => network.locator(getTripLink(tripAddress));
  const getSelect = (tripAddress: string): Locator =>
    network.getByRole('listitem').filter({ has: getTripLink(tripAddress) }).getByTestId('network-trip-select');

  return {
    async closeTripProgress(tripAddress): Promise<void> {
      await progress.getByTestId('network-trip-progress-close').click();
      await expect(progress).toHaveCount(0);
      await expect(getSelect(tripAddress)).toHaveAttribute('aria-pressed', 'false');
    },
    async expectNoTrips(): Promise<void> {
      await networkRobot.openListTab('trips');
      await expect(network.getByTestId('network-trip-empty')).toBeVisible();
      await expect(rows).toHaveCount(0);
    },
    async expectStatus(tripAddress, status): Promise<void> {
      await expect(getRow(tripAddress)).toHaveAttribute('data-status', String(status));
    },
    async expectVehicle(tripAddress, carrierName, registrationNumber): Promise<void> {
      const row = getRow(tripAddress);

      await expect(row).toContainText(carrierName);
      await expect(row).toContainText(registrationNumber);
    },
    async openFromApp(): Promise<void> {
      await navigation.clickSection('network');
      await navigation.expectSection('network');
      await networkRobot.openListTab('trips');
    },
    async openTrip(tripAddress): Promise<void> {
      await getRow(tripAddress).click();
      await navigation.expectAddress(tripAddress);
    },
    async selectTrip(tripAddress): Promise<void> {
      const select = getSelect(tripAddress);
      await select.click();
      await expect(select).toHaveAttribute('aria-pressed', 'true');
      await expect(progress.locator('[aria-current="step"]')).toBeVisible();
    },
  };
};
