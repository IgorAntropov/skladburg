import type { ReactElement } from 'react';

import { useEffect } from 'react';

import { useI18n } from '@/shared/i18n';
import {
  createCachedModuleLoader,
  useChunkLoader,
} from '@/shared/lib/module-loader';
import {
  ChunkLoadNotice,
  SkeletonGroup,
  useDelayedVisibility,
} from '@/shared/ui';

import type { TransportRequestOffersProps } from './TransportRequestOffers';

import { TransportSkeleton } from './TransportData';

const loadOffers = createCachedModuleLoader(() => import('./TransportRequestOffers'));

export const TransportRequestOffersSlot = (props: TransportRequestOffersProps): ReactElement => {
  const { t } = useI18n();
  const { load, state } = useChunkLoader(loadOffers);
  const isFilled = useDelayedVisibility(state.kind === 'idle' || state.kind === 'loading');

  useEffect(() => {
    load();
  }, [load]);

  if (state.kind === 'failed') {
    return (
      <ChunkLoadNotice
        message={t('routing.chunkError.message')}
        onRetry={load}
        recovery={state.recovery}
        repeatedMessage={t('routing.chunkError.repeated')}
      />
    );
  }

  if (state.kind === 'loaded') {
    return <state.module.TransportRequestOffers {...props} />;
  }

  return <SkeletonGroup isFilled={isFilled} label={props.t('transport.loading')}><TransportSkeleton /></SkeletonGroup>;
};
