import type { ReactElement } from 'react';

import { PermissionCode } from '@skladburg/contracts/access/v1/permission';
import {
  useId,
  useState,
} from 'react';

import {
  useCan,
  useSessionQuery,
} from '@/entities/session';
import { isReadAccessDenied } from '@/shared/api';
import { useI18n } from '@/shared/i18n';
import {
  createCachedModuleLoader,
  useChunkLoader,
} from '@/shared/lib/module-loader';
import {
  AccessButton,
  Button,
  ChunkLoadNotice,
  Skeleton,
  SkeletonGroup,
  useFocusHandoff,
} from '@/shared/ui';

import { replenishmentPolicyMessages } from '../../i18n/replenishmentPolicyRu';

interface WarehouseReplenishmentPolicySlotProps {
  onEditingChange: (isEditing: boolean) => void;
  productId: string;
  productName: string;
  warehouseId: string;
}

const loadPolicy = createCachedModuleLoader(() => import('./WarehouseReplenishmentPolicy'));

export const WarehouseReplenishmentPolicySlot = ({
  onEditingChange, productId, productName, warehouseId,
}: WarehouseReplenishmentPolicySlotProps): null | ReactElement => {
  const { createSectionTranslator, t: baseText } = useI18n();
  const t = createSectionTranslator(replenishmentPolicyMessages);
  const { data: session, error: sessionError } = useSessionQuery();
  const canViewPolicy = useCan(PermissionCode.AUTO_ORDER_VIEW, { kind: 'organization' });
  const canViewWarehouse = useCan(PermissionCode.WAREHOUSE_VIEW, { kind: 'warehouse', warehouseId });
  const { load, state } = useChunkLoader(loadPolicy);
  const { ref: buttonRef, requestFocus } = useFocusHandoff<HTMLButtonElement>('warehouse-supply-policy');
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();
  const isMember = session?.memberships.some(membership => membership.organizationId === session.actingOrganizationId) === true;

  const handleOpen = (): void => {
    setIsOpen(true);
    load();
  };

  const handleClose = (): void => {
    setIsOpen(false);
    requestFocus();
  };

  if (isReadAccessDenied(sessionError) || !isMember || !canViewPolicy || !canViewWarehouse) {
    return null;
  }

  return (
    <div className="min-w-0" id={panelId}>
      {!isOpen && (
        <AccessButton
          access={{ status: 'allowed' }}
          aria-controls={panelId}
          aria-expanded={false}
          data-testid="warehouse-supply-policy-open"
          onClick={handleOpen}
          ref={buttonRef}
          variant="secondary"
        >
          {t('supplyPolicy.open')}
        </AccessButton>
      )}
      {isOpen && state.kind === 'loaded' && (
        <state.module.WarehouseReplenishmentPolicy
          onClose={handleClose}
          onEditingChange={onEditingChange}
          productId={productId}
          productName={productName}
          warehouseId={warehouseId}
        />
      )}
      {isOpen && state.kind === 'failed' && (
        <div className="flex flex-col items-start gap-2">
          <ChunkLoadNotice
            message={baseText('routing.chunkError.message')}
            onRetry={load}
            recovery={state.recovery}
            repeatedMessage={baseText('routing.chunkError.repeated')}
          />
          <Button onClick={handleClose} variant="secondary">{t('supplyPolicy.close')}</Button>
        </div>
      )}
      {isOpen && (state.kind === 'loading' || state.kind === 'idle') && (
        <SkeletonGroup isFilled label={baseText('routing.section.loading')}><Skeleton className="h-24 w-full" /></SkeletonGroup>
      )}
    </div>
  );
};
