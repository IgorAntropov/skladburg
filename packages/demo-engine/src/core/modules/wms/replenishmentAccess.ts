import type { Product } from '@skladburg/contracts/catalog/v1/catalog';
import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';

import { EntityKind } from '@skladburg/contracts/common/v1/entity';

import type { PermissionCallerValue } from '../../access/index';
import type { IDomainErrors } from '../../errors/index';
import type { IStateReader } from '../../state/index';

import { isWarehouseInScope } from '../../access/permissionScope';

interface ReplenishmentPairValue {
  product: Product;
  warehouse: Warehouse;
}

export const enforceReplenishmentPermission = (
  errors: IDomainErrors,
  caller: PermissionCallerValue,
  permission: 'inventory_view' | 'marketplace_view' | 'warehouse_view',
  warehouseId: string | undefined,
): void => {
  if (!caller.permissions.some(grant => grant.permission === permission
    && (warehouseId === undefined ? grant.isOrganizationWide : isWarehouseInScope(grant, warehouseId)))) {
    throw errors.permissionDenied(permission, warehouseId);
  }
};

export const authorizeReplenishmentPair = (
  reader: IStateReader,
  errors: IDomainErrors,
  caller: PermissionCallerValue,
  permission: 'auto_order_manage' | 'auto_order_view',
  request: { productId: string; warehouseId: string },
): ReplenishmentPairValue => {
  if (caller.admission.kind !== 'membership') {
    throw errors.permissionDenied(permission);
  }
  const { productId, warehouseId } = request;
  enforceReplenishmentPermission(errors, caller, 'warehouse_view', warehouseId);
  const warehouse = reader.get('warehouses', warehouseId);
  if (warehouse?.tenantId !== caller.organizationId) {
    throw errors.notFound(EntityKind.WAREHOUSE);
  }
  const product = reader.get('products', productId);
  if (product?.tenantId !== caller.organizationId) {
    throw errors.notFound(EntityKind.PRODUCT);
  }
  return { product, warehouse };
};
