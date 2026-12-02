import type { IEngineConnection } from '@skladburg/demo-engine/client';

import type { IDemoControl } from './demoControlTypes';

export const createDemoControl = (connection: IEngineConnection): IDemoControl => ({
  ...connection.control,
  onStatus: listener => connection.onStatus(listener),
});
