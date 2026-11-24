import type { Timestamp } from '@bufbuild/protobuf/wkt';
import type {
  Deal,
  DealTransition,
} from '@skladburg/contracts/deal/v1/deal';
import type { TripRecord } from '@skladburg/contracts/logistics/v1/trip_records';
import type { ReviewRatings } from '@skladburg/contracts/reputation/v1/reputation';

import { fromBinary } from '@bufbuild/protobuf';
import { DeliveryMethod } from '@skladburg/contracts/catalog/v1/showcase';
import { DealStatus } from '@skladburg/contracts/deal/v1/deal';
import {
  DocumentStatus,
  DocumentType,
} from '@skladburg/contracts/document/v1/document';
import { TripStatus } from '@skladburg/contracts/logistics/v1/trip_records';
import { ProfileKind } from '@skladburg/contracts/organization/v1/organization';
import { PublishedOrganizationReviewSchema } from '@skladburg/contracts/reputation/v1/reputation';

import type { IStateReader } from '../../state/index';

import {
  readNanoseconds,
  readTransportWindow,
} from '../logistics/transportMatching';

interface RatingDealValue {
  deal: Deal;
  trip: TripRecord | undefined;
}

interface RatingFactsValue {
  closedDealCount: number;
  delivery: RatingObservationValue;
  openDisputeCount: number;
  pastDisputeCount: number;
  receipt: RatingObservationValue;
  response: RatingObservationValue;
  reviews: RatingObservationValue;
}

interface RatingObservationValue {
  sampleCount: number;
  totalBasisPoints: number;
}

const MAX_SCORE_BASIS_POINTS = 10_000;
const NANOSECONDS_PER_HOUR = 3_600_000_000_000n;
const SUPPLIER_REPLIES = [DealStatus.AGREED, DealStatus.COUNTER_OFFERED, DealStatus.REJECTED];
const CUSTOMER_REPLIES = [DealStatus.AGREED, DealStatus.REJECTED];
const OBSERVED_TRIP_STATUSES = [TripStatus.ARRIVED, TripStatus.DELIVERED, TripStatus.CLOSED];

const emptyObservation = (): RatingObservationValue => ({ sampleCount: 0, totalBasisPoints: 0 });

const addScore = (observation: RatingObservationValue, scoreBasisPoints: number): void => {
  observation.sampleCount += 1;
  observation.totalBasisPoints += scoreBasisPoints;
};

const addOutcome = (observation: RatingObservationValue, isPositive: boolean | undefined): void => {
  if (isPositive !== undefined) {
    addScore(observation, isPositive ? MAX_SCORE_BASIS_POINTS : 0);
  }
};

const readCarrierDeals = (read: IStateReader, organizationId: string): RatingDealValue[] => {
  const deals = new Map<string, RatingDealValue>();
  for (const trip of read.listBy('trips', 'carrierOrganizationId', organizationId)) {
    if (!OBSERVED_TRIP_STATUSES.includes(trip.status) || deals.has(trip.dealId)) {
      continue;
    }

    const deal = read.get('deals', trip.dealId);
    if (deal?.deliveryMethod === DeliveryMethod.EXCHANGE
      && deal.customerOrganizationId === trip.customerOrganizationId
      && deal.supplierOrganizationId === trip.supplierOrganizationId
      && deal.customerOrganizationId !== organizationId && deal.supplierOrganizationId !== organizationId) {
      deals.set(deal.id, { deal, trip });
    }
  }

  return [...deals.values()];
};

const readDeals = (read: IStateReader, organizationId: string, role: ProfileKind): RatingDealValue[] => {
  switch (role) {
    case ProfileKind.CARRIER:
      return readCarrierDeals(read, organizationId);
    case ProfileKind.CUSTOMER:
      return read.listBy('deals', 'customerOrganizationId', organizationId).map(deal => ({ deal, trip: undefined }));
    case ProfileKind.SUPPLIER:
      return read.listBy('deals', 'supplierOrganizationId', organizationId).map(deal => ({ deal, trip: undefined }));
    case ProfileKind.UNSPECIFIED:
      return [];
  }
};

const isDeliveryOnTime = (trip: TripRecord | undefined): boolean | undefined => {
  const window = readTransportWindow(trip?.transportOrder?.deliveryWindow);
  const arrivedAt = readNanoseconds(trip?.arrivedAt);
  return window === undefined || arrivedAt === undefined ? undefined : arrivedAt >= window.start && arrivedAt <= window.end;
};

const isReceiptWithoutDiscrepancies = (read: IStateReader, dealId: string): boolean | undefined => {
  const documents = read.listBy('documents', 'dealId', dealId);
  if (!documents.some(document => document.type === DocumentType.RECEIPT_TITLE && document.status === DocumentStatus.SIGNED)) {
    return undefined;
  }

  return !documents.some(document => document.type === DocumentType.RECEIPT_DISCREPANCY_ACT
    && (document.status === DocumentStatus.APPROVED || document.status === DocumentStatus.SIGNED));
};

const isResponseWithinWindow = (
  requestedAt: Timestamp | undefined, respondedAt: Timestamp | undefined, responseWindowNanoseconds: bigint,
): boolean | undefined => {
  const requested = readNanoseconds(requestedAt);
  const responded = readNanoseconds(respondedAt);
  return requested === undefined || responded === undefined || responded < requested
    ? undefined
    : responded - requested <= responseWindowNanoseconds;
};

const isSupplierReply = (transition: DealTransition): boolean =>
  transition.actorSide === ProfileKind.SUPPLIER && transition.from === DealStatus.SUBMITTED && SUPPLIER_REPLIES.includes(transition.to);

const readSupplierResponse = (deal: Deal, responseWindowNanoseconds: bigint): boolean | undefined =>
  isResponseWithinWindow(deal.submittedAt, deal.transitions.find(isSupplierReply)?.at, responseWindowNanoseconds);

const readCustomerResponse = (deal: Deal, responseWindowNanoseconds: bigint): boolean | undefined => {
  const counterOfferIndex = deal.transitions.findIndex(transition =>
    isSupplierReply(transition) && transition.to === DealStatus.COUNTER_OFFERED);
  if (counterOfferIndex === -1) {
    return undefined;
  }

  const reply = deal.transitions.find((transition, index) => index > counterOfferIndex && transition.actorSide === ProfileKind.CUSTOMER
    && transition.from === DealStatus.COUNTER_OFFERED && CUSTOMER_REPLIES.includes(transition.to));
  return isResponseWithinWindow(deal.transitions[counterOfferIndex]?.at, reply?.at, responseWindowNanoseconds);
};

const readReviewCriteria = (role: ProfileKind, ratings: ReviewRatings | undefined): readonly number[] | undefined => {
  const value = ratings?.value;
  switch (value?.case) {
    case 'carrier':
      return role === ProfileKind.CARRIER ? [value.value.cargoSafety, value.value.punctuality] : undefined;
    case 'customer':
      return role === ProfileKind.CUSTOMER ? [value.value.acceptanceSpeed, value.value.paymentSpeed] : undefined;
    case 'supplier':
      return role === ProfileKind.SUPPLIER ? [value.value.quality, value.value.timeliness, value.value.documents] : undefined;
    case undefined:
      return undefined;
  }
};

const readReviewObservations = (read: IStateReader, organizationId: string, role: ProfileKind): RatingObservationValue => {
  const reviews = emptyObservation();
  for (const { reviewBytes } of read.listBy('dealReviews', 'targetOrganizationId', organizationId)) {
    const review = fromBinary(PublishedOrganizationReviewSchema, reviewBytes);
    if (review.role !== role) {
      continue;
    }

    const criteria = readReviewCriteria(role, review.ratings);
    if (criteria?.every(score => Number.isInteger(score) && score >= 1 && score <= 5)) {
      const criteriaSum = criteria.reduce((sum, score) => sum + score, 0);
      addScore(reviews, (criteriaSum - criteria.length) * MAX_SCORE_BASIS_POINTS / (criteria.length * 4));
    }
  }
  return reviews;
};

export const collectRatingFacts = (
  read: IStateReader, organizationId: string, role: ProfileKind, responseWindowHours: number,
): RatingFactsValue => {
  const delivery = emptyObservation();
  const receipt = emptyObservation();
  const response = emptyObservation();
  const responseWindowNanoseconds = BigInt(responseWindowHours) * NANOSECONDS_PER_HOUR;
  let closedDealCount = 0;
  let openDisputeCount = 0;
  let pastDisputeCount = 0;

  for (const { deal, trip } of readDeals(read, organizationId, role)) {
    if (role === ProfileKind.SUPPLIER) {
      addOutcome(response, readSupplierResponse(deal, responseWindowNanoseconds));
    }
    if (role === ProfileKind.CUSTOMER) {
      addOutcome(response, readCustomerResponse(deal, responseWindowNanoseconds));
    }
    if (role === ProfileKind.CARRIER) {
      addOutcome(delivery, isDeliveryOnTime(trip));
    }
    if (deal.status === DealStatus.CLAIM) {
      openDisputeCount += 1;
    }
    if (deal.status !== DealStatus.CLOSED || (role === ProfileKind.CARRIER && trip?.status !== TripStatus.CLOSED)) {
      continue;
    }

    closedDealCount += 1;
    if (deal.transitions.some(transition => transition.to === DealStatus.CLAIM)) {
      pastDisputeCount += 1;
    }
    if (role === ProfileKind.SUPPLIER) {
      addOutcome(receipt, isReceiptWithoutDiscrepancies(read, deal.id));
    }
  }

  return {
    closedDealCount,
    delivery,
    openDisputeCount,
    pastDisputeCount,
    receipt,
    response,
    reviews: readReviewObservations(read, organizationId, role),
  };
};
