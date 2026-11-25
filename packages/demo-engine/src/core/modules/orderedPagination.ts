import type { PageRequest } from '@skladburg/contracts/common/v1/page';

import type { IDomainErrors } from '../errors/index';
import type { PageValue } from './pagination';

import { sha256 } from './documents/sha256';
import {
  DEFAULT_PAGE_SIZE,
  paginate,
} from './pagination';

export const paginateOrdered = <TItem>(
  items: readonly TItem[], getKey: (item: TItem) => string, scope: readonly unknown[],
  request: PageRequest | undefined, errors: IDomainErrors,
): PageValue<TItem> => {
  const requestedSize = request?.pageSize ?? 0;
  const pageSize = requestedSize === 0 ? DEFAULT_PAGE_SIZE : requestedSize;
  if (!request?.pageToken && items.length <= pageSize) {
    return paginate(items, getKey, request, errors);
  }
  const fingerprint = sha256(new TextEncoder().encode(JSON.stringify([scope, items.map(getKey)])));
  return paginate(items, item => `${fingerprint}:${getKey(item)}`, request, errors);
};
