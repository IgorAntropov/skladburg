import type { ReactElement } from 'react';

import { useMemo } from 'react';

import type { ObjectRefValue } from '@/shared/routing';

import { useActingContext } from '@/shared/api';
import { useI18n } from '@/shared/i18n';
import { ObjectInspector } from '@/widgets/object-inspector';

import type { NetworkMapModelStateValue } from '../api/useNetworkMapModel';

import { findNetworkMapObject } from '../lib/findNetworkMapObject';
import { getInspectorSkeletonKind } from '../lib/getInspectorSkeletonKind';
import { loadNetworkInspector } from './loadNetworkInspector';
import { NetworkChunkSlot } from './NetworkChunkSlot';
import { NetworkInspectorSkeleton } from './NetworkInspectorSkeleton';

interface NetworkInspectorProps {
  focus: ObjectRefValue;
  onClose: () => void;
  state: NetworkMapModelStateValue;
}

export const NetworkInspector = ({ focus, onClose, state }: NetworkInspectorProps): ReactElement => {
  const { t } = useI18n();
  const { organizationId } = useActingContext();

  const { data } = state;
  const isMapObject = focus.type === 'site' || focus.type === 'city' || focus.type === 'organization';
  const isPending = data === undefined && state.error === null;
  const skeletonKind = getInspectorSkeletonKind(focus.type);
  const isOwnOrganization = focus.type === 'organization' && focus.id === organizationId;

  const foundObject = useMemo(
    () => (data === undefined || !isMapObject ? undefined : findNetworkMapObject(data, focus)),
    [data, focus, isMapObject],
  );

  let title: string | undefined;

  if (foundObject?.kind === 'site') {
    title = foundObject.site.label;
  }
  else if (foundObject?.kind === 'city') {
    title = foundObject.city.name;
  }
  else if (foundObject?.kind === 'organization') {
    title = foundObject.sites[0]?.organizationName ?? t('object.type.organization');
  }
  else if (isMapObject) {
    title = t(`object.type.${focus.type}`);
  }

  return (
    <div className="contents" data-testid="network-inspector">
      <ObjectInspector focus={focus} onClose={onClose} title={title}>
        {isMapObject
          ? (
              <NetworkChunkSlot
                isPending={isPending}
                loader={loadNetworkInspector}
                loadingLabel={t('network.inspector.loading')}
                skeleton={<NetworkInspectorSkeleton isOwn={isOwnOrganization} kind={skeletonKind} />}
              >
                {({ NetworkInspectorBody }) => <NetworkInspectorBody focus={focus} state={state} />}
              </NetworkChunkSlot>
            )
          : undefined}
      </ObjectInspector>
    </div>
  );
};
