import type { AppAddressValue } from './addressTypes';

import { OBJECT_ROUTES } from './addressTypes';

export const formatAddressPath = (address: AppAddressValue): string => {
  switch (address.kind) {
    case 'home':
      return '/';
    case 'object': {
      const { id, replenishmentProductId, type } = address.object;
      const path = `/${OBJECT_ROUTES[type].segment}/${id}`;
      return type === 'warehouse' && replenishmentProductId !== undefined ? `${path}/replenishment/${replenishmentProductId}` : path;
    }
    case 'section':
      return `/${address.section}`;
  }
};
