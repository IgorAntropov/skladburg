import type { Deal } from '@skladburg/contracts/deal/v1/deal';
import type { Trip } from '@skladburg/contracts/logistics/v1/logistics';

import { DealStatus } from '@skladburg/contracts/deal/v1/deal';
import { TripStatus } from '@skladburg/contracts/logistics/v1/trip_records';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';

type NetworkIndicatorKindValue = 'carrierInTransit' | 'carrierWithoutAssignment' | 'customerAcceptance'
  | 'customerOpen' | 'supplierConfirmation' | 'supplierOpen';

interface NetworkIndicatorsInputValue {
  deals: readonly Deal[] | undefined;
  organizationId: string;
  sides: readonly ProfileKind[];
  trips: readonly Trip[] | undefined;
}

interface NetworkIndicatorValue {
  count: number;
  kind: NetworkIndicatorKindValue;
}

const INACTIVE_DEAL_STATUSES = new Set([DealStatus.CANCELLED, DealStatus.CLOSED, DealStatus.REJECTED, DealStatus.UNSPECIFIED]);

export const readNetworkIndicators = ({ deals, organizationId, sides, trips }: NetworkIndicatorsInputValue): NetworkIndicatorValue[] => {
  const priority: NetworkIndicatorValue[] = [];
  const totals: NetworkIndicatorValue[] = [];

  if (deals !== undefined && sides.includes(ProfileKind.CUSTOMER)) {
    const orders = deals.filter(deal => deal.customerOrganizationId === organizationId);
    const acceptance = orders.filter(deal => deal.status === DealStatus.ARRIVED || deal.status === DealStatus.ACCEPTING);
    priority.push({ count: acceptance.length, kind: 'customerAcceptance' });
    totals.push({ count: orders.filter(deal => !INACTIVE_DEAL_STATUSES.has(deal.status)).length, kind: 'customerOpen' });
  }

  if (deals !== undefined && sides.includes(ProfileKind.SUPPLIER)) {
    const orders = deals.filter(deal => deal.supplierOrganizationId === organizationId);
    priority.push({ count: orders.filter(deal => deal.status === DealStatus.SUBMITTED).length, kind: 'supplierConfirmation' });
    totals.push({ count: orders.filter(deal => !INACTIVE_DEAL_STATUSES.has(deal.status)).length, kind: 'supplierOpen' });
  }

  if (trips !== undefined && sides.includes(ProfileKind.CARRIER)) {
    const ownTrips = trips.filter((trip) => {
      const carrierId = trip.transportOrder?.carrierOrganizationId;

      return (carrierId === '' || carrierId === undefined ? trip.mapTrack?.carrierOrganizationId : carrierId) === organizationId;
    });
    priority.push({ count: ownTrips.filter(trip => trip.status === TripStatus.IN_TRANSIT).length, kind: 'carrierInTransit' });
    const pending = ownTrips.filter(trip => trip.status === TripStatus.AWAITING_CONFIRMATION || trip.status === TripStatus.CONFIRMED);
    totals.push({ count: pending.length, kind: 'carrierWithoutAssignment' });
  }

  return [...priority, ...totals].slice(0, 3);
};
