import {
  organizationChannel,
  userChannel,
} from '@skladburg/contracts/runtime';

import type {
  ApiQueryMetaValue,
  RealtimeEventCaseValue,
} from '@/shared/api';

const NOTIFICATION_EVENT_CASES: readonly RealtimeEventCaseValue[] = ['notificationsChanged', 'supportAccessChanged', 'userChanged'];

export const createNotificationQueryMeta = (organizationId: string | undefined, userId: string | undefined): ApiQueryMetaValue => ({
  channels: [
    ...organizationId === undefined ? [] : [organizationChannel(organizationId)],
    ...userId === undefined ? [] : [userChannel(userId)],
  ],
  eventCases: NOTIFICATION_EVENT_CASES,
});
