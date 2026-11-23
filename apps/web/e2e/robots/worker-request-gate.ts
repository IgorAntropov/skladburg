import type {
  JSHandle,
  Page,
} from '@playwright/test';

interface WorkerRequestGateValue {
  attempts: number;
  send: (() => void) | undefined;
  status: number | undefined;
}

declare global {
  interface Window {
    __workerRequestGate: undefined | WorkerRequestGateValue;
  }
}

const holdFirstRequest = (methodPath: string): void => {
  const gate: WorkerRequestGateValue = { attempts: 0, send: undefined, status: undefined };
  window.__workerRequestGate = gate;
  const original: unknown = Reflect.get(Worker.prototype, 'postMessage');
  if (typeof original !== 'function') {
    throw new Error('Worker.postMessage is unavailable');
  }

  Worker.prototype.postMessage = function (
    this: Worker,
    message: unknown,
    transfer?: StructuredSerializeOptions | Transferable[],
  ): void {
    const send = (): void => {
      Reflect.apply(original, this, [message, transfer]);
    };
    if (typeof message !== 'object' || message === null || !('type' in message) || message.type !== 'request'
      || !('url' in message) || typeof message.url !== 'string'
      || !message.url.endsWith(methodPath)
      || !('requestId' in message) || typeof message.requestId !== 'string') {
      send();
      return;
    }
    gate.attempts += 1;
    if (gate.attempts !== 1) {
      send();
      return;
    }
    const { requestId } = message;
    const handleResponse = (event: MessageEvent): void => {
      const reply: unknown = event.data;
      if (typeof reply === 'object' && reply !== null && 'requestId' in reply && reply.requestId === requestId
        && 'type' in reply && reply.type === 'response' && 'status' in reply && typeof reply.status === 'number') {
        gate.status = reply.status;
        this.removeEventListener('message', handleResponse);
      }
    };
    this.addEventListener('message', handleResponse);
    gate.send = send;
  };
};

export const setupWorkerRequestGate = async (page: Page, methodPath: string): Promise<void> => {
  await page.addInitScript(holdFirstRequest, methodPath);
};

export const readWorkerRequestGate = (page: Page): Promise<JSHandle<WorkerRequestGateValue>> =>
  page.evaluateHandle((): WorkerRequestGateValue => {
    if (window.__workerRequestGate === undefined) {
      throw new Error('The Worker request gate was not initialized');
    }
    return window.__workerRequestGate;
  });
export const releaseWorkerRequest = (gate: JSHandle<WorkerRequestGateValue>): Promise<void> => gate.evaluate((state): void => {
  const send = state.send;
  if (send === undefined) {
    throw new Error('There is no Worker request waiting to be delivered');
  }
  state.send = undefined;
  send();
});
