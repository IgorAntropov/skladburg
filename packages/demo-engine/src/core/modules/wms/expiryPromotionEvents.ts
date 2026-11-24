import { create } from '@bufbuild/protobuf';
import { ExpiryPromotionsChangedSchema } from '@skladburg/contracts/event/v1/event';
import { organizationChannel } from '@skladburg/contracts/runtime';

import type { ExpiryPromotionRecordValue } from '../../state/expiryPromotionRecord';
import type { IStateTransaction } from '../../state/index';
import type { IEventOutbox } from '../moduleRuntime';

export const publishExpiryPromotionsChanged = (
  transaction: IStateTransaction, outbox: IEventOutbox, promotion: ExpiryPromotionRecordValue,
): void => {
  const organizationIds = new Set([promotion.supplierOrganizationId]);
  for (const warehouseId of promotion.destinationIds) {
    const warehouse = transaction.get('warehouses', warehouseId);
    if (warehouse !== undefined) {
      organizationIds.add(warehouse.tenantId);
    }
  }
  for (const organizationId of organizationIds) {
    outbox.add(transaction, organizationChannel(organizationId), {
      case: 'expiryPromotionsChanged', value: create(ExpiryPromotionsChangedSchema),
    });
  }
};
