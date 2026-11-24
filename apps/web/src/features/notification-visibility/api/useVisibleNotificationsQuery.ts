import type { ListNotificationsResponse } from '@skladburg/contracts/notification/v1/notification';
import type { UseQueryResult } from '@tanstack/react-query';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { useCallback } from 'react';

import { useNotificationsQuery } from '@/entities/notification';
import {
  isPermissionGranted,
  useSessionQuery,
} from '@/entities/session';
import { useActingContext } from '@/shared/api';

const ORGANIZATION_SCOPE = { kind: 'organization' } as const;

export const useVisibleNotificationsQuery = (): UseQueryResult<ListNotificationsResponse> => {
  const { organizationId } = useActingContext();
  const { data: session, error } = useSessionQuery();

  const select = useCallback((response: ListNotificationsResponse): ListNotificationsResponse => {
    const permissions = session?.permissions ?? [];
    const canViewMarketplace = error === null && organizationId !== undefined && session?.actingOrganizationId === organizationId
      && session.memberships.some(membership => membership.organizationId === organizationId)
      && isPermissionGranted(permissions, PermissionCode.MARKETPLACE_VIEW, ORGANIZATION_SCOPE);
    const canViewProposals = canViewMarketplace && isPermissionGranted(permissions, PermissionCode.AUTO_ORDER_VIEW, ORGANIZATION_SCOPE);
    const canViewPromotions = canViewMarketplace && isPermissionGranted(permissions, PermissionCode.PROMOTION_VIEW, ORGANIZATION_SCOPE);
    let hiddenUnread = 0;
    const notifications = response.notifications.filter(({ params, readAt }) => {
      if (params.case === 'expiryPromotionAvailable') {
        if (!canViewPromotions && readAt === undefined) {
          hiddenUnread++;
        }
        return canViewPromotions;
      }
      if (params.case !== 'replenishmentProposalReady') {
        return true;
      }
      const scope = { kind: 'warehouse', warehouseId: params.value.warehouseId } as const;
      const canRead = canViewProposals && isPermissionGranted(permissions, PermissionCode.WAREHOUSE_VIEW, scope)
        && isPermissionGranted(permissions, PermissionCode.INVENTORY_VIEW, scope);
      if (!canRead && readAt === undefined) {
        hiddenUnread++;
      }
      return canRead;
    });
    return notifications.length === response.notifications.length
      ? response
      : { ...response, notifications, unreadCount: Math.max(0, response.unreadCount - hiddenUnread) };
  }, [error, organizationId, session]);

  return useNotificationsQuery(select);
};
