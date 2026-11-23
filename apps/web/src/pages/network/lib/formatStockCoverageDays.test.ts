import {
  expect,
  it,
} from 'vitest';

import { formatStockCoverageDays } from './formatStockCoverageDays';

it('localizes finite coverage days without rounding int64 hundredths', () => {
  expect(formatStockCoverageDays('ru', 200n)).toBe('2 дня');
  expect(formatStockCoverageDays('ru', 0n)).toBe('0 дней');
  expect(formatStockCoverageDays('ru', 125n)).toBe('1,25 дня');
  expect(formatStockCoverageDays('en', 9_007_199_254_740_993n)).toBe('90,071,992,547,409.93 days');
});
