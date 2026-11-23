import type {
  Listing,
  Product,
} from '@skladburg/contracts/catalog/v1/catalog';
import type { Deal } from '@skladburg/contracts/deal/v1/deal';
import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';

import { timestampMs } from '@bufbuild/protobuf/wkt';
import { DealStatus } from '@skladburg/contracts/deal/v1/deal';
import { TripStatus } from '@skladburg/contracts/logistics/v1/trip_records';

import type { IStateReader } from '../../state/index';
import type { ProductLinkRecordValue } from '../deals/productLinkRecords';

import { compareIds } from '../../state/table';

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

const compareClosedDeals = (first: Deal, second: Deal): number => {
  const closedAt = (deal: Deal): number => {
    const timestamp = deal.transitions.findLast(transition => transition.to === DealStatus.CLOSED)?.at ?? deal.updatedAt;
    return timestamp === undefined ? 0 : timestampMs(timestamp);
  };
  return closedAt(second) - closedAt(first) || compareIds(first.id, second.id);
};

export const readReplenishmentSuppliers = (read: IStateReader, warehouse: Warehouse, product: Product): ReplenishmentSuppliersValue => {
  const organizationId = warehouse.tenantId;
  const links = read.listBy('productLinks', 'customerOrganizationId', organizationId).filter(link =>
    link.customerProductId === product.id && link.supplierOrganizationId !== organizationId);
  const supplierIds = new Set(links.map(link => link.supplierOrganizationId));
  const listings = [...supplierIds].flatMap(supplierId => read.listBy('listings', 'tenantId', supplierId)
    .filter(listing => matchesLink(listing, links)));
  const listingById = new Map(listings.map(listing => [listing.id, listing]));
  const lastClosed = read.listBy('deals', 'customerOrganizationId', organizationId).filter(deal =>
    deal.shipToWarehouseId === warehouse.id && deal.status === DealStatus.CLOSED
    && !deal.transitions.some(transition => transition.to === DealStatus.CLAIM)
    && deal.lines.some((line) => {
      const listing = listingById.get(line.listingId);
      return line.quantity > 0n && line.productSnapshot?.baseUnit === product.baseUnit && listing?.tenantId === deal.supplierOrganizationId;
    })).sort(compareClosedDeals)[0];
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
