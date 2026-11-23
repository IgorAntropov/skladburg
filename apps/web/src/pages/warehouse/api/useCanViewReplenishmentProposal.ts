import { PermissionCode } from '@skladburg/contracts/access/v1/permission';

import {
  isPermissionGranted,
  useSessionQuery,
} from '@/entities/session';
import {
  isReadAccessDenied,
  useActingContext,
} from '@/shared/api';

export const useCanViewReplenishmentProposal = (warehouseId: string): boolean => {
  const { organizationId, userId } = useActingContext();
  const { data: session, error } = useSessionQuery();
  const permissions = session?.permissions ?? [];
  const warehouseScope = { kind: 'warehouse', warehouseId } as const;
  const organizationScope = { kind: 'organization' } as const;
  const isMember = session?.memberships.some(membership => membership.organizationId === organizationId) === true;

  return organizationId !== undefined && userId !== undefined && session?.actingOrganizationId === organizationId
    && !isReadAccessDenied(error) && isMember
    && isPermissionGranted(permissions, PermissionCode.AUTO_ORDER_VIEW, organizationScope)
    && isPermissionGranted(permissions, PermissionCode.MARKETPLACE_VIEW, organizationScope)
    && isPermissionGranted(permissions, PermissionCode.WAREHOUSE_VIEW, warehouseScope)
    && isPermissionGranted(permissions, PermissionCode.INVENTORY_VIEW, warehouseScope);
};
