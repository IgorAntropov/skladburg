import {
  expect,
  it,
} from 'vitest';

import {
  readForecastRefreshInterval,
  readNextForecastDay,
} from './warehouseForecastRefresh';

it.each([
  ['Europe/Moscow', Date.UTC(2026, 9, 12, 8), Date.UTC(2026, 9, 12, 21)],
  ['America/New_York', Date.UTC(2026, 10, 1, 4), Date.UTC(2026, 10, 2, 5)],
  ['America/New_York', Date.UTC(2026, 2, 8, 5), Date.UTC(2026, 2, 9, 4)],
])('finds the next local date boundary in %s from %d', (timeZone, asOfMs, nextDayMs) => {
  expect(readNextForecastDay(asOfMs, timeZone)).toBe(nextDayMs);
});

it('schedules in real time at the world speed and leaves paused worlds quiet', () => {
  expect(readForecastRefreshInterval(90_000, 30_000, 10)).toBe(6_000);
  expect(readForecastRefreshInterval(90_000, 91_000, 1)).toBe(1_000);
  expect(readForecastRefreshInterval(90_000, 30_000, 0)).toBe(false);
  expect(readForecastRefreshInterval(90_000, 30_000, Number.NaN)).toBe(false);
});
