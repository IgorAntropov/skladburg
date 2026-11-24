import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';

import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';

import type {
  EffectivePermissionValue,
  PermissionCallerValue,
} from '../../access/index';
import type { IDomainErrors } from '../../errors/index';
import type { ExpiryPromotionRecordValue } from '../../state/expiryPromotionRecord';
import type { IStateReader } from '../../state/index';

import { isWarehouseInScope } from '../../access/index';
import { isProfileVerified } from '../../visibility/index';

export const canViewExpiryPromotion = (
  permissions: readonly EffectivePermissionValue[], warehouseId: string,
): boolean => ['marketplace_view', 'promotion_view'].every(name => permissions.some(grant => grant.permission === name
  && grant.isOrganizationWide))
&& permissions.some(grant => grant.permission === 'warehouse_view' && isWarehouseInScope(grant, warehouseId));

export const readVisiblePromotionDestinations = (
  reader: IStateReader, permissions: readonly EffectivePermissionValue[], organizationId: string, promotion: ExpiryPromotionRecordValue,
): Warehouse[] => {
  const organization = reader.get('organizations', organizationId);
  if (!promotion.isApproved || organization === undefined || !isProfileVerified(organization, ProfileKind.CUSTOMER)) {
    return [];
  }
  return promotion.destinationIds.flatMap((warehouseId) => {
    const warehouse = reader.get('warehouses', warehouseId);
    return warehouse?.tenantId === organizationId && canViewExpiryPromotion(permissions, warehouseId) ? [warehouse] : [];
  });
};

export const authorizeSupplierPromotionWarehouse = (
  reader: IStateReader, errors: IDomainErrors, caller: PermissionCallerValue, warehouseId: string,
  permission: 'promotion_edit' | 'promotion_view',
): Warehouse => {
  const organization = reader.get('organizations', caller.organizationId);
  if (caller.admission.kind !== 'membership' || organization === undefined || !isProfileVerified(organization, ProfileKind.SUPPLIER)) {
    throw errors.permissionDenied(permission);
  }
  for (const name of ['warehouse_view', 'inventory_view']) {
    if (!caller.permissions.some(grant => grant.permission === name && isWarehouseInScope(grant, warehouseId))) {
      throw errors.permissionDenied(name, warehouseId);
    }
  }
  const warehouse = reader.get('warehouses', warehouseId);
  if (warehouse?.tenantId !== caller.organizationId) {
    throw errors.notFound(EntityKind.WAREHOUSE);
  }
  return warehouse;
};
