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

type ReplenishmentPermissionValue
  = 'auto_order_approve' | 'auto_order_manage' | 'auto_order_view' | 'deal_approve'
    | 'deal_create' | 'deal_view' | 'inventory_view' | 'marketplace_view' | 'warehouse_view';

const SEND_PERMISSIONS = ['auto_order_approve', 'auto_order_view', 'marketplace_view', 'deal_create', 'deal_view', 'deal_approve'] as const;

export const hasReplenishmentPermission = (
  caller: PermissionCallerValue,
  permission: ReplenishmentPermissionValue,
  warehouseId: string | undefined,
): boolean => caller.permissions.some(grant => grant.permission === permission
  && (warehouseId === undefined ? grant.isOrganizationWide : isWarehouseInScope(grant, warehouseId)));

export const enforceReplenishmentPermission = (
  errors: IDomainErrors,
  caller: PermissionCallerValue,
  permission: ReplenishmentPermissionValue,
  warehouseId: string | undefined,
): void => {
  if (!hasReplenishmentPermission(caller, permission, warehouseId)) {
    throw errors.permissionDenied(permission, warehouseId);
  }
};

export const enforceReplenishmentSendPermissions = (errors: IDomainErrors, caller: PermissionCallerValue, warehouseId: string): void => {
  for (const permission of SEND_PERMISSIONS) {
    enforceReplenishmentPermission(errors, caller, permission, undefined);
  }
  enforceReplenishmentPermission(errors, caller, 'inventory_view', warehouseId);
};

export const canDelegateReplenishment = (caller: PermissionCallerValue, warehouseId: string): boolean =>
  caller.admission.kind === 'membership' && SEND_PERMISSIONS.every(permission => hasReplenishmentPermission(caller, permission, undefined))
  && hasReplenishmentPermission(caller, 'auto_order_manage', undefined)
  && hasReplenishmentPermission(caller, 'warehouse_view', warehouseId) && hasReplenishmentPermission(caller, 'inventory_view', warehouseId);

export const authorizeReplenishmentPair = (
  reader: IStateReader,
  errors: IDomainErrors,
  caller: PermissionCallerValue,
  permission: 'auto_order_approve' | 'auto_order_manage' | 'auto_order_view',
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
