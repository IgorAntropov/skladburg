import type { Deal } from '@skladburg/contracts/deal/v1/deal';

import { DeliveryMethod } from '@skladburg/contracts/catalog/v1/showcase';
import { EntityKind } from '@skladburg/contracts/common/v1/entity';
import { DealStatus } from '@skladburg/contracts/deal/v1/deal';
import { TripStatus } from '@skladburg/contracts/logistics/v1/trip_records';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';

import type { AdmittedCallerValue } from '../../access/index';
import type { IDomainErrors } from '../../errors/index';
import type { IStateReader } from '../../state/index';

import { isProfileVerified } from '../../visibility/index';
import { isDealVisibleToOrganization } from '../deals/dealVisibility';
import { readTripForDeal } from '../logistics/tripRecords';

export interface ReviewParticipantValue {
  organizationId: string;
  organizationName: string;
  role: ProfileKind;
}

const resolveCarrierId = (reader: IStateReader, deal: Deal): string | undefined => {
  if (deal.deliveryMethod !== DeliveryMethod.EXCHANGE) {
    return undefined;
  }
  const trip = readTripForDeal(reader, deal.id);
  const carrierId = trip?.transportOrder?.carrierOrganizationId;
  return trip?.status === TripStatus.CLOSED && trip.customerOrganizationId === deal.customerOrganizationId
    && trip.supplierOrganizationId === deal.supplierOrganizationId && carrierId !== deal.customerOrganizationId
    && carrierId !== deal.supplierOrganizationId
    ? carrierId
    : undefined;
};

export const readReviewCounterparties = (
  reader: IStateReader, errors: IDomainErrors, caller: AdmittedCallerValue, dealId: string,
): ReviewParticipantValue[] => {
  const { organizationId } = caller;
  const deal = reader.get('deals', dealId);
  if (deal === undefined || caller.admission.kind !== 'membership') {
    throw errors.notFound(EntityKind.DEAL);
  }

  const carrierId = resolveCarrierId(reader, deal);
  const carrier = carrierId === organizationId ? reader.get('organizations', organizationId) : undefined;
  const isCarrier = carrier !== undefined && isProfileVerified(carrier, ProfileKind.CARRIER);
  if (!isCarrier && !isDealVisibleToOrganization(deal, organizationId)) {
    throw errors.notFound(EntityKind.DEAL);
  }
  const permission = isCarrier ? 'trip_view' : 'deal_view';
  if (!caller.permissions.some(grant => grant.permission === permission && grant.isOrganizationWide)) {
    throw errors.permissionDenied(permission);
  }
  if (deal.status !== DealStatus.CLOSED) {
    throw errors.invalidTransition(EntityKind.DEAL, String(deal.status), 'review');
  }

  const parties = [
    { organizationId: deal.supplierOrganizationId, role: ProfileKind.SUPPLIER },
    { organizationId: deal.customerOrganizationId, role: ProfileKind.CUSTOMER },
    ...(carrierId === undefined ? [] : [{ organizationId: carrierId, role: ProfileKind.CARRIER }]),
  ];
  return parties.flatMap((party) => {
    const organization = reader.get('organizations', party.organizationId);
    return party.organizationId === organizationId || organization === undefined ? [] : [{ ...party, organizationName: organization.name }];
  });
};
