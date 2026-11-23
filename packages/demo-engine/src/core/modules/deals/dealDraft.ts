import type {
  CreateDealDraftRequest,
  Deal,
  DealLine,
  DraftDealLine,
} from '@skladburg/contracts/deal/v1/deal';

import { create } from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import {
  DealSchema,
  DealStatus,
} from '@skladburg/contracts/deal/v1/deal';

import type { IStateTransaction } from '../../state/index';
import type { IModuleRuntime } from '../moduleRuntime';
import type { DealAvailabilityValue } from './dealCatalog';

import { markImportedListingsUsed } from '../import/markImportedListingsUsed';
import { requireDealPartyProfiles } from './dealAccess';
import {
  buildDraftLines,
  checkDealDate,
  quoteDealDelivery,
} from './dealCatalog';
import {
  getOrCreateSupplyContract,
  linkDealProducts,
} from './dealProducts';
import { sumDealLines } from './dealRules';

type DealDraftContextValue = Pick<Deal,
  'customerOrganizationId' | 'desiredDate' | 'shipFromCityId' | 'shipToWarehouseId' | 'supplierOrganizationId'>;

type DealDraftValue = Pick<CreateDealDraftRequest,
  'dealId' | 'desiredDate' | 'isUrgent' | 'lines' | 'shipFromCityId' | 'shipToWarehouseId' | 'supplierOrganizationId'>;

export const prepareDraftTerms = (
  runtime: IModuleRuntime,
  transaction: IStateTransaction,
  context: DealDraftContextValue,
  requested: readonly DraftDealLine[],
  previous: readonly DealLine[],
  availabilityFor: DealAvailabilityValue | undefined,
): Pick<Deal, 'deliveryTotal' | 'goodsTotal' | 'lines'> => {
  checkDealDate(runtime, transaction, context, context.desiredDate);
  const lines = buildDraftLines(runtime, transaction, context, requested, previous, availabilityFor);
  const deliveryTotal = quoteDealDelivery(runtime, transaction, context, lines, availabilityFor);
  const goodsTotal = sumDealLines(runtime.errors, lines, deliveryTotal);
  linkDealProducts(runtime, transaction, context.customerOrganizationId, context.supplierOrganizationId, lines);
  markImportedListingsUsed(transaction, context.supplierOrganizationId, lines.map(line => line.listingId));
  return { deliveryTotal, goodsTotal, lines };
};

export const prepareDealDraft = (
  runtime: IModuleRuntime,
  transaction: IStateTransaction,
  customerOrganizationId: string,
  request: DealDraftValue,
  availabilityFor: DealAvailabilityValue | undefined,
): Deal => {
  requireDealPartyProfiles(transaction, runtime.errors, request.supplierOrganizationId, customerOrganizationId);
  const dealContext = { ...request, customerOrganizationId };
  const terms = prepareDraftTerms(runtime, transaction, dealContext, request.lines, [], availabilityFor);
  const contract = getOrCreateSupplyContract(runtime, transaction, request.supplierOrganizationId, customerOrganizationId);
  const number = transaction.list('deals').reduce((max, deal) => Math.max(max, deal.number), 1000) + 1;
  if (number > 2_147_483_647) {
    throw runtime.errors.unavailable();
  }
  const at = timestampFromMs(transaction.worldTimeMs);
  return create(DealSchema, {
    ...terms,
    contractId: contract.id,
    createdAt: at,
    customerOrganizationId,
    desiredDate: request.desiredDate,
    id: request.dealId,
    isUrgent: request.isUrgent,
    number,
    shipFromCityId: request.shipFromCityId,
    shipToWarehouseId: request.shipToWarehouseId,
    status: DealStatus.DRAFT,
    supplierOrganizationId: request.supplierOrganizationId,
    updatedAt: at,
    version: 1,
  });
};
