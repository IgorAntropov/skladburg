import type { Notification } from '@skladburg/contracts/notification/v1/notification';

import { timestampMs } from '@bufbuild/protobuf/wkt';
import { NotificationKind } from '@skladburg/contracts/notification/v1/notification';

import type {
  I18nSnapshotValue,
  SectionTranslate,
} from '@/shared/i18n';

import {
  formatWarehouseSensorAlert,
  getDealNoticeKey,
} from '@/entities/notification';

import type { NotificationCatalogValue } from '../../i18n/notificationSection';

export type FormatNotificationTime = (instantMs: number) => string;

export type NotificationTranslate = SectionTranslate<NotificationCatalogValue>;

const formatSupportAccess = (
  t: NotificationTranslate,
  formatTime: FormatNotificationTime,
  { kind, params }: Notification,
): string => {
  if (params.case !== 'supportAccess') {
    return t('notification.message.unknown');
  }

  const { expiresAt, staffDisplayName, ticketNumber } = params.value;

  if (kind === NotificationKind.SUPPORT_ACCESS_REQUESTED) {
    return t('notification.message.supportAccessRequested', { ticketNumber: String(ticketNumber) });
  }

  if (kind !== NotificationKind.SUPPORT_EMERGENCY_ACCESS_STARTED) {
    return t('notification.message.unknown');
  }

  return expiresAt === undefined
    ? t('notification.message.supportEmergencyAccessStartedOpen', { staff: staffDisplayName })
    : t('notification.message.supportEmergencyAccessStarted', {
        expiresAt: formatTime(timestampMs(expiresAt)),
        staff: staffDisplayName,
      });
};

export const formatNotificationMessage = (
  t: NotificationTranslate,
  formatTime: FormatNotificationTime,
  createSectionTranslator: I18nSnapshotValue['createSectionTranslator'],
  notification: Notification,
): string => {
  const { params } = notification;

  switch (params.case) {
    case 'dealUpdate': {
      const { counterpartyName, dealNumber, notice } = params.value;

      return t(`notification.message.${getDealNoticeKey(notice)}`, {
        counterpartyName,
        dealNumber: String(dealNumber),
      });
    }
    case 'expiryPromotionAvailable':
      return t('notification.message.expiryPromotionAvailable', { product: params.value.productName });
    case 'partnerVerified': {
      const { organizationName, verificationLevel } = params.value;

      return t('notification.message.partnerVerified', { organizationName, verificationLevel });
    }
    case 'replenishmentProposalReady':
      return t('notification.message.replenishmentProposalReady');
    case 'supportAccess':
      return formatSupportAccess(t, formatTime, notification);
    case 'supportReply': {
      const { ticketNumber } = params.value;

      return t('notification.message.supportReply', { ticketNumber: String(ticketNumber) });
    }
    case undefined:
      return t('notification.message.unknown');
    case 'verificationNextLevel': {
      const { currentLevel, nextLevel } = params.value;

      return t('notification.message.verificationNextLevel', { currentLevel, nextLevel });
    }
    case 'warehouseCreated': {
      const { cityName, warehouseName } = params.value;

      return t('notification.message.warehouseCreated', { cityName, warehouseName });
    }
    case 'warehouseSensorAlert':
      return formatWarehouseSensorAlert(createSectionTranslator, params.value);
  }
};
