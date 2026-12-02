import type {
  Locator,
  Page,
} from '@playwright/test';

import { expect } from '@playwright/test';

import { createProfileMenuLocators } from './profile-menu-locators.ts';

const MINUTE_MS = 60_000;
const SMALLEST_STEP_MS = 5 * MINUTE_MS;
const TIME_STEPS = [
  { durationMs: 24 * 60 * MINUTE_MS, id: '24-hours' },
  { durationMs: 12 * 60 * MINUTE_MS, id: '12-hours' },
  { durationMs: 60 * MINUTE_MS, id: '1-hour' },
  { durationMs: SMALLEST_STEP_MS, id: '5-minutes' },
] as const;

interface DemoTimeRobotValue {
  advanceClock: (elapsedMs: number) => Promise<void>;
  expectClockAtLeast: (worldTimeMs: number) => Promise<void>;
  readClock: () => Promise<number>;
}

const readTime = async (time: Locator): Promise<number> => Date.parse((await time.getAttribute('datetime')) ?? '');

export const createDemoTimeRobot = (page: Page): DemoTimeRobotValue => {
  const { button, menu } = createProfileMenuLocators(page);
  const clock = page.getByTestId('top-bar-clock-slot').locator('time');
  const panel = page.getByTestId('demo-time-panel');
  const panelTime = panel.getByTestId('demo-time-current');

  return {
    async advanceClock(elapsedMs): Promise<void> {
      await button.click();
      await menu.getByTestId('profile-menu-demo-time').click();
      await expect(panelTime).toHaveAttribute('datetime', /\S/u);

      let remainingMs = Math.ceil(elapsedMs / SMALLEST_STEP_MS) * SMALLEST_STEP_MS;
      for (const { durationMs, id } of TIME_STEPS) {
        const advance = panel.getByTestId(`demo-time-advance-${id}`);

        while (remainingMs >= durationMs) {
          const currentMs = await readTime(panelTime);
          await advance.click();
          await expect.poll(() => readTime(panelTime)).toBeGreaterThanOrEqual(currentMs + durationMs);
          remainingMs -= durationMs;
        }
      }

      await panel.getByTestId('demo-time-close').click();
      await expect(panel).toBeHidden();
    },
    async expectClockAtLeast(worldTimeMs): Promise<void> {
      await expect(clock).toHaveAttribute('datetime', /\S/u);
      await expect.poll(() => readTime(clock)).toBeGreaterThanOrEqual(worldTimeMs);
    },
    async readClock(): Promise<number> {
      await expect(clock).toHaveAttribute('datetime', /\S/u);
      return readTime(clock);
    },
  };
};
