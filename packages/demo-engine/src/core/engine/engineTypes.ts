import type { Event } from '@skladburg/contracts/event/v1/event';

import type { DemoScenarioValue } from '../../protocol/demoScenario';
import type { DemoTimeTargetValue } from '../../protocol/demoTime';
import type { EngineSubscriptionValue } from '../events/index';
import type { ReceivingManifestValue } from '../modules/wms/inboundPlan';
import type {
  ClockSnapshotValue,
  IEngineStorage,
  IRealTimeSource,
} from '../ports/index';
import type { DemoPersonaListItemValue } from '../protocol';
import type { EngineSeedValue } from '../seed/seedConfig';

export interface CreateEngineOptionsValue {
  demoScenario?: DemoScenarioValue | undefined;
  epoch: string;
  generateLayoutSessionId?: (() => string) | undefined;
  isDemoWarehouseEnabled?: boolean | undefined;
  realTime: IRealTimeSource;
  seed?: EngineSeedValue;
  storage: IEngineStorage;
  wmsInboundManifests?: ReadonlyMap<string, ReceivingManifestValue> | undefined;
  wmsInboundWarehouseIds?: readonly string[] | undefined;
  wmsOutboundWarehouseIds?: readonly string[] | undefined;
}

export interface IDemoEngine {
  advanceWorldTime: (target: DemoTimeTargetValue) => Promise<boolean>;
  checkpoint: () => Promise<void>;
  epoch: () => string;
  getClockSnapshot: () => ClockSnapshotValue;
  handle: (request: Request, tabId?: string) => Promise<Response>;
  listPersonas: () => readonly DemoPersonaListItemValue[];
  reset: (epoch: string) => Promise<void>;
  subscribe: (channel: string, headers: Headers, listener: (events: readonly Event[]) => void) => EngineSubscriptionValue;
  tick: () => Promise<void>;
}
