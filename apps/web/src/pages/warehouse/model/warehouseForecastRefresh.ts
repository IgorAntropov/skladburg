const FIND_NEXT_DAY_WINDOW_MS = 36 * 60 * 60_000;
const MIN_REFRESH_DELAY_MS = 1_000;
const MAX_TIMEOUT_MS = 2_147_483_647;

export const readNextForecastDay = (asOfMs: number, timeZone: string): number => {
  const formatDate = new Intl.DateTimeFormat('en-CA', { day: 'numeric', month: 'numeric', timeZone, year: 'numeric' });
  const currentDate = formatDate.format(asOfMs);
  let before = asOfMs;
  let after = asOfMs + FIND_NEXT_DAY_WINDOW_MS;
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2);
    if (formatDate.format(middle) === currentDate) {
      before = middle;
    }
    else {
      after = middle;
    }
  }
  return after;
};

export const readForecastRefreshInterval = (nextDayMs: number, worldTimeMs: number, timeScale: number): false | number => {
  if (!Number.isFinite(timeScale) || timeScale <= 0) {
    return false;
  }
  return Math.min(MAX_TIMEOUT_MS, Math.max(MIN_REFRESH_DELAY_MS, Math.ceil((nextDayMs - worldTimeMs) / timeScale)));
};
