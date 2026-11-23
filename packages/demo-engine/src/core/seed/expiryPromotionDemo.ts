import { SeedOrganizationId } from './seedIds';
import { SEED_WMS_OUTBOUND_WAREHOUSE_ID } from './seedWarehouseWorkspaceConfig';

export const EXPIRY_PROMOTION_DEMO = {
  dailyQuantityBase: 100_000n,
  discountBasisPoints: 2_000,
  documentNumber: 'DEMO-EXPIRY-GALA-01',
  expiresAfterDays: 4,
  productId: 'd0010002-0000-4000-8000-000000000000',
  quantityBase: 480_000n,
  tenantId: SeedOrganizationId.SUPPLIER_1,
  warehouseId: SEED_WMS_OUTBOUND_WAREHOUSE_ID,
} as const;
