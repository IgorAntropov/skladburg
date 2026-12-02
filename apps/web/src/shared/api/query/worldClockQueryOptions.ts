import type { UndefinedInitialDataOptions } from '@tanstack/react-query';

import { timestampMs } from '@bufbuild/protobuf/wkt';
import { ClockService } from '@skladburg/contracts/clock/v1/clock';
import { queryOptions } from '@tanstack/react-query';

import type { ApiClient } from '../client/apiClientTypes';
import type { WorldClockReadingValue } from './worldClockTypes';

const WORLD_CLOCK_STALE_TIME_MS = 5 * 60_000;
const WORLD_CLOCK_QUERY_KEY = ['world-clock', 'current'] as const;

type WorldClockQueryKeyValue = typeof WORLD_CLOCK_QUERY_KEY;

export const readWorldClock = async (client: ApiClient): Promise<WorldClockReadingValue> => {
  const response = await client.service(ClockService).getWorldClock({});
  const receivedAtMs = performance.now();

  if (response.worldTime === undefined) {
    throw new Error('world_time_missing');
  }

  return {
    receivedAtMs,
    snapshot: { timeScale: response.timeScale, worldTimeMs: timestampMs(response.worldTime) },
  };
};

export const createWorldClockQueryOptions = (
  client: ApiClient,
): UndefinedInitialDataOptions<WorldClockReadingValue, Error, WorldClockReadingValue, WorldClockQueryKeyValue> => queryOptions({
  queryFn: () => readWorldClock(client),
  queryKey: WORLD_CLOCK_QUERY_KEY,
  refetchOnWindowFocus: 'always',
  staleTime: WORLD_CLOCK_STALE_TIME_MS,
});
