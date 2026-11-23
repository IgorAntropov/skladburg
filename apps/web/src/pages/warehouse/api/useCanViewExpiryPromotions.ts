import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';

import { isProfileVerified } from '@/entities/organization';
import {
  isPermissionGranted,
  useSessionQuery,
} from '@/entities/session';
import {
  isReadAccessDenied,
  useActingContext,
} from '@/shared/api';

export const useCanViewExpiryPromotions = (warehouse: Pick<Warehouse, 'id' | 'tenantId'>): boolean => {
  const { organizationId, userId } = useActingContext();
  const { data: session, error } = useSessionQuery();
  if (organizationId !== warehouse.tenantId || userId === undefined || session?.user?.id !== userId
    || session.actingOrganizationId !== organizationId || isReadAccessDenied(error)) {
    return false;
  }
  const organization = session.organizations.find(candidate => candidate.id === organizationId);
  const isMember = session.memberships.some(membership => membership.organizationId === organizationId && membership.userId === userId);
  const scope = { kind: 'warehouse', warehouseId: warehouse.id } as const;
  return isMember && isProfileVerified(organization?.profiles ?? [], ProfileKind.SUPPLIER)
    && isPermissionGranted(session.permissions, PermissionCode.PROMOTION_VIEW, { kind: 'organization' })
    && isPermissionGranted(session.permissions, PermissionCode.INVENTORY_VIEW, scope)
    && isPermissionGranted(session.permissions, PermissionCode.WAREHOUSE_VIEW, scope);
};
