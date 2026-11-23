import type { Warehouse } from '@skladburg/contracts/organization/v1/organization';
import type { ReactElement } from 'react';

import {
  useId,
  useState,
} from 'react';

import { useI18n } from '@/shared/i18n';
import {
  createCachedModuleLoader,
  useChunkLoader,
} from '@/shared/lib/module-loader';
import {
  AccessButton,
  ChunkLoadNotice,
  Skeleton,
  SkeletonGroup,
} from '@/shared/ui';

import type { WarehouseWorkTranslate } from '../../i18n/workspaceSection';

import { useCanViewExpiryPromotions } from '../../api/useCanViewExpiryPromotions';

interface WarehouseExpiryPromotionsSlotProps {
  t: WarehouseWorkTranslate;
  warehouse: Warehouse;
}

const loadPromotions = createCachedModuleLoader(() => import('./WarehouseExpiryPromotions'));

export const WarehouseExpiryPromotionsSlot = ({ t, warehouse }: WarehouseExpiryPromotionsSlotProps): null | ReactElement => {
  const { t: baseText } = useI18n();
  const canRead = useCanViewExpiryPromotions(warehouse);
  const { load, state } = useChunkLoader(loadPromotions);
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();
  const labelId = useId();

  const handleToggle = (): void => {
    if (!isOpen) {
      load();
    }
    setIsOpen(!isOpen);
  };

  if (!canRead) {
    return null;
  }
  return (
    <>
      <AccessButton
        access={{ status: 'allowed' }}
        aria-controls={panelId}
        aria-expanded={isOpen}
        data-testid="warehouse-expiry-promotions-toggle"
        id={labelId}
        onClick={handleToggle}
        variant="secondary"
      >
        {t('warehouseWork.expiryPromotions')}
      </AccessButton>
      <section aria-labelledby={labelId} data-testid="warehouse-expiry-promotions" hidden={!isOpen} id={panelId}>
        {isOpen && state.kind === 'loaded' && <state.module.WarehouseExpiryPromotions t={t} warehouse={warehouse} />}
        {isOpen && state.kind === 'failed' && (
          <ChunkLoadNotice
            message={baseText('routing.chunkError.message')}
            onRetry={load}
            recovery={state.recovery}
            repeatedMessage={baseText('routing.chunkError.repeated')}
          />
        )}
        {isOpen && (state.kind === 'loading' || state.kind === 'idle') && (
          <SkeletonGroup isFilled label={baseText('routing.section.loading')}><Skeleton className="h-32 w-full" /></SkeletonGroup>
        )}
      </section>
    </>
  );
};
