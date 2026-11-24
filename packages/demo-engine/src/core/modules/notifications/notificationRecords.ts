import { timestampMs } from '@bufbuild/protobuf/wkt';
import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import { getPermissionName } from '@skladburg/contracts/runtime';

import type { EffectivePermissionValue } from '../../access/index';
import type {
  IStateReader,
  NotificationRecordValue,
} from '../../state/index';

import {
  isWarehouseInScope,
  resolveEffectivePermissions,
} from '../../access/index';
import { compareIds } from '../../state/index';
import { isDealVisibleToOrganization } from '../deals/index';
import { readVisiblePromotionDestinations } from '../wms/expiryPromotionAccess';

const DEAL_VIEW_PERMISSION = getPermissionName(PermissionCode.DEAL_VIEW);
const SENSOR_VIEW_PERMISSION = getPermissionName(PermissionCode.SENSOR_VIEW);

const compareNewestFirst = (current: NotificationRecordValue, next: NotificationRecordValue): number => {
  const currentMs = current.notification.createdAt === undefined ? 0 : timestampMs(current.notification.createdAt);
  const nextMs = next.notification.createdAt === undefined ? 0 : timestampMs(next.notification.createdAt);

  return nextMs - currentMs || compareIds(current.notification.id, next.notification.id);
};

export const isUnread = (record: NotificationRecordValue): boolean => record.notification.readAt === undefined;

export const canViewReplenishmentNotice = (permissions: readonly EffectivePermissionValue[], warehouseId: string): boolean =>
  ['auto_order_view', 'marketplace_view'].every(name =>
    permissions.some(permission => permission.permission === name && permission.isOrganizationWide))
  && ['inventory_view', 'warehouse_view'].every(name =>
    permissions.some(permission => permission.permission === name && isWarehouseInScope(permission, warehouseId)));

export const listUserNotifications = (
  reader: IStateReader,
  userId: string,
  organizationId: string,
): NotificationRecordValue[] => {
  const membership = reader.listBy('memberships', 'userId', userId).find(candidate => candidate.organizationId === organizationId);
  const permissions = membership === undefined ? [] : resolveEffectivePermissions(reader, membership);
  const canViewDeals = permissions.some(
    permission => permission.permission === DEAL_VIEW_PERMISSION && permission.isOrganizationWide,
  );
  const sensorView = permissions.find(permission => permission.permission === SENSOR_VIEW_PERMISSION);

  return reader.listBy('notifications', 'userId', userId)
    .filter(({ notification }) => {
      if (notification.organizationId !== organizationId) {
        return false;
      }

      if (notification.params.case === 'warehouseSensorAlert') {
        const { warehouseId } = notification.params.value;
        return sensorView !== undefined && isWarehouseInScope(sensorView, warehouseId)
          && reader.get('warehouses', warehouseId)?.tenantId === organizationId;
      }

      if (notification.params.case === 'replenishmentProposalReady') {
        const { productId, warehouseId } = notification.params.value;
        return canViewReplenishmentNotice(permissions, warehouseId)
          && reader.get('warehouses', warehouseId)?.tenantId === organizationId
          && reader.get('products', productId)?.tenantId === organizationId;
      }

      if (notification.params.case === 'expiryPromotionAvailable') {
        const promotion = reader.get('expiryPromotions', notification.params.value.promotionId);
        return promotion !== undefined && readVisiblePromotionDestinations(reader, permissions, organizationId, promotion).length > 0;
      }

      if (notification.params.case !== 'dealUpdate') {
        return true;
      }

      const deal = reader.get('deals', notification.params.value.dealId);

      return canViewDeals && deal !== undefined && isDealVisibleToOrganization(deal, organizationId);
    })
    .sort(compareNewestFirst);
};

export const countUnreadNotifications = (reader: IStateReader, userId: string, organizationId: string): number =>
  listUserNotifications(reader, userId, organizationId).filter(isUnread).length;
