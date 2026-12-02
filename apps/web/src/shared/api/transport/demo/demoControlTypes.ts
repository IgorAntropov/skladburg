import type {
  DemoPersonaListItemValue,
  EngineConnectionStatusValue,
  IDemoTimeControl,
} from '@skladburg/demo-engine/client';

export type DemoEngineStatusValue = EngineConnectionStatusValue;

export interface IDemoControl {
  listPersonas: () => Promise<readonly DemoPersonaListItemValue[]>;
  onReset: (listener: (epoch: string) => void) => () => void;
  onStatus: (listener: (status: DemoEngineStatusValue) => void) => () => void;
  reset: () => Promise<void>;
  time?: IDemoTimeControl | undefined;
}
