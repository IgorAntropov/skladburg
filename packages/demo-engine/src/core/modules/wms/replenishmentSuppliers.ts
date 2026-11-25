import type {
  Listing,
  Product,
} from '@skladburg/contracts/catalog/v1/catalog';
import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';

import { TripStatus } from '@skladburg/contracts/logistics/v1/trip_records';

import type { IStateReader } from '../../state/index';
import type { ProductLinkRecordValue } from '../deals/productLinkRecords';

import {
  compareRecentlyClosedDeals,
  isSuccessfullyClosedDeal,
} from '../deals/closedDealHistory';

export interface ReplenishmentSuppliersValue {
  hasProductLinks: boolean;
  historicalCarrier: ReplenishmentHistoricalCarrierValue | undefined;
  historicalSupplierId: string | undefined;
  listings: readonly Listing[];
}

interface ReplenishmentHistoricalCarrierValue {
  carrierId: string;
  shipFromCityId: string;
  supplierId: string;
}

const matchesLink = (listing: Listing, links: readonly ProductLinkRecordValue[]): boolean =>
  links.some(link => link.supplierOrganizationId === listing.tenantId && link.supplierProductId === listing.productId);

export const readReplenishmentSuppliers = (read: IStateReader, warehouse: Warehouse, product: Product): ReplenishmentSuppliersValue => {
  const organizationId = warehouse.tenantId;
  const links = read.listBy('productLinks', 'customerOrganizationId', organizationId).filter(link =>
    link.customerProductId === product.id && link.supplierOrganizationId !== organizationId);
  const supplierIds = new Set(links.map(link => link.supplierOrganizationId));
  const listings = [...supplierIds].flatMap(supplierId => read.listBy('listings', 'tenantId', supplierId)
    .filter(listing => matchesLink(listing, links)));
  const listingById = new Map(listings.map(listing => [listing.id, listing]));
  const lastClosed = read.listBy('deals', 'customerOrganizationId', organizationId).filter(deal =>
    deal.shipToWarehouseId === warehouse.id && isSuccessfullyClosedDeal(deal)
    && deal.lines.some((line) => {
      const listing = listingById.get(line.listingId);
      return line.quantity > 0n && line.productSnapshot?.baseUnit === product.baseUnit && listing?.tenantId === deal.supplierOrganizationId;
    })).sort(compareRecentlyClosedDeals)[0];
  const trip = lastClosed === undefined ? undefined : read.listBy('trips', 'dealId', lastClosed.id)[0];
  const transportOrder = trip?.transportOrder;
  const hasHistoricalRoute = lastClosed !== undefined && trip?.customerOrganizationId === organizationId
    && trip.supplierOrganizationId === lastClosed.supplierOrganizationId && trip.status === TripStatus.CLOSED
    && transportOrder?.delivery?.warehouseId === warehouse.id && transportOrder.delivery.organizationId === organizationId
    && transportOrder.pickup?.cityId === lastClosed.shipFromCityId
    && transportOrder.pickup.organizationId === lastClosed.supplierOrganizationId;
  const historicalCarrier = hasHistoricalRoute
    ? { carrierId: transportOrder.carrierOrganizationId, shipFromCityId: lastClosed.shipFromCityId,
        supplierId: lastClosed.supplierOrganizationId }
    : undefined;
  return {
    hasProductLinks: links.length > 0,
    historicalCarrier,
    historicalSupplierId: lastClosed?.supplierOrganizationId,
    listings,
  };
};
