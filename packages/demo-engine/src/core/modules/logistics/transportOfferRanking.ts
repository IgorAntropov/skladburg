import type {
  TransportOffer,
  TransportRequestRecord,
} from '@skladburg/contracts/logistics/v1/logistics_records';

import {
  TransportRecommendationReason,
  TransportRequestStatus,
} from '@skladburg/contracts/logistics/v1/logistics_records';
import { TripStatus } from '@skladburg/contracts/logistics/v1/trip_records';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';

import type { IStateReader } from '../../state/index';

import { compareIds } from '../../state/table';
import { SUPPORTED_CURRENCY_CODE } from '../catalog/catalogRules';
import {
  compareRecentlyClosedDeals,
  isSuccessfullyClosedDeal,
} from '../deals/closedDealHistory';
import {
  compareProfileRatings,
  readProfileRating,
} from '../reputation/ratingScore';
import { canCarryTransportRequest } from './transportMatching';
import { readTripForDeal } from './tripRecords';

export { paginateOrdered } from '../orderedPagination';

interface TransportCandidateValue {
  isCompatible: boolean;
  offer: TransportOffer;
  ratingBasisPoints: number | undefined;
  recommendationReason: TransportRecommendationReason;
}

const findLastSuccessfulCarrier = (read: IStateReader, request: TransportRequestRecord): string | undefined => {
  const current = read.get('deals', request.dealId);
  if (current === undefined || current.lines.length === 0) {
    return undefined;
  }
  const listingIds = new Set(current.lines.map(line => line.listingId));
  const history = read.listBy('deals', 'customerOrganizationId', current.customerOrganizationId).filter(deal =>
    deal.id !== current.id && isSuccessfullyClosedDeal(deal) && deal.supplierOrganizationId === current.supplierOrganizationId
    && deal.shipFromCityId === request.fromCityId
    && deal.lines.length === current.lines.length && deal.lines.every(line => listingIds.has(line.listingId)));

  for (const deal of history.sort(compareRecentlyClosedDeals)) {
    const trip = readTripForDeal(read, deal.id);
    const order = trip?.transportOrder;
    if (trip?.status === TripStatus.CLOSED && trip.customerOrganizationId === current.customerOrganizationId
      && trip.supplierOrganizationId === current.supplierOrganizationId && order?.pickup?.cityId === request.fromCityId
      && order.delivery?.cityId === request.toCityId && order.pickup.organizationId === current.supplierOrganizationId
      && order.delivery.organizationId === current.customerOrganizationId) {
      return order.carrierOrganizationId;
    }
  }
  return undefined;
};

const compareCandidates = (current: TransportCandidateValue, prev: TransportCandidateValue): number => {
  if (current.isCompatible !== prev.isCompatible) {
    return current.isCompatible ? -1 : 1;
  }
  const currentAmount = current.offer.amount?.amountMinor ?? 0n;
  const prevAmount = prev.offer.amount?.amountMinor ?? 0n;
  if (currentAmount !== prevAmount) {
    return currentAmount < prevAmount ? -1 : 1;
  }
  return compareProfileRatings(current.ratingBasisPoints, prev.ratingBasisPoints) || compareIds(current.offer.id, prev.offer.id);
};

const compareReasons = (first: TransportCandidateValue, second: TransportCandidateValue | undefined): TransportRecommendationReason => {
  if (second?.isCompatible !== true) {
    return TransportRecommendationReason.ONLY_COMPATIBLE_OFFER;
  }
  if (first.offer.amount?.amountMinor !== second.offer.amount?.amountMinor) {
    return TransportRecommendationReason.LOWEST_PRICE;
  }
  return compareProfileRatings(first.ratingBasisPoints, second.ratingBasisPoints) === 0
    ? TransportRecommendationReason.EQUAL_TERMS
    : TransportRecommendationReason.RATING;
};

export const rankTransportOffers = (read: IStateReader, request: TransportRequestRecord, nowMs: number): TransportCandidateValue[] => {
  const candidates = read.listBy('transportOffers', 'transportRequestId', request.id).map<TransportCandidateValue>((offer) => {
    const { carrierOrganizationId } = offer;
    const isCompatible = request.status === TransportRequestStatus.OPEN && offer.amount?.currencyCode === SUPPORTED_CURRENCY_CODE
      && offer.amount.amountMinor > 0n
      && canCarryTransportRequest(read, request, carrierOrganizationId, nowMs);
    return {
      isCompatible,
      offer,
      ratingBasisPoints: isCompatible ? readProfileRating(read, carrierOrganizationId, ProfileKind.CARRIER) : undefined,
      recommendationReason: TransportRecommendationReason.UNSPECIFIED,
    };
  }).sort(compareCandidates);
  const [first, second] = candidates;
  if (first?.isCompatible !== true) {
    return candidates;
  }

  const previousCarrierId = findLastSuccessfulCarrier(read, request);
  const historical = candidates.find(candidate => candidate.isCompatible && candidate.offer.carrierOrganizationId === previousCarrierId);
  if (historical !== undefined) {
    return [{ ...historical, recommendationReason: TransportRecommendationReason.LAST_SUCCESSFUL_TRIP },
      ...candidates.filter(candidate => candidate !== historical)];
  }
  return [{ ...first, recommendationReason: compareReasons(first, second) }, ...candidates.slice(1)];
};
