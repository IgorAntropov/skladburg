import type { UseQueryResult } from '@tanstack/react-query';

import { useQuery } from '@tanstack/react-query';

import type { WorldClockReadingValue } from '@/shared/api';

import {
  createWorldClockQueryOptions,
  useApiClient,
} from '@/shared/api';

export const useWorldClockQuery = (): UseQueryResult<WorldClockReadingValue> => {
  const client = useApiClient();

  return useQuery(createWorldClockQueryOptions(client));
};
