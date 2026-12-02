import {
  Code,
  ConnectError,
} from '@connectrpc/connect';

import type {
  DemoPersonaListItemValue,
  EngineClientMessageValue,
  EngineControlMessageValue,
  EngineControlRequestValue,
  EngineControlResultMessageValue,
  EngineHostMessageValue,
  EngineRequestMessageValue,
  EngineResponseMessageValue,
  IEnginePort,
} from '../protocol/index';
import type {
  EngineConnectionOptionsValue,
  EngineConnectionStatusValue,
  EngineSubscriptionHandlersValue,
  IDemoTimeControl,
  IEngineConnection,
} from './types';

import {
  decodeErrorDetail,
  ENGINE_REQUEST_TIMEOUT_MS,
  EngineControlCommand,
  parseEngineHostMessage,
  restoreResponse,
  serializeRequest,
} from '../protocol/index';

type EngineReplyMessageValue = EngineControlResultMessageValue | EngineResponseMessageValue;

interface PendingReplyValue {
  fail: (reason: unknown) => void;
  succeed: (reply: EngineReplyMessageValue) => void;
}

const createUnavailableError = (reason: string): ConnectError =>
  new ConnectError(reason, Code.Unavailable);

const invokeHandler = (handlerName: string, call: () => void): void => {
  try {
    call();
  }
  catch (error) {
    console.log('> EngineConnection -> invokeHandler:', { error, handlerName });
  }
};

const notifyListeners = <TArgs extends unknown[]>(
  handlerName: string,
  listeners: Set<(...args: TArgs) => void>,
  ...args: TArgs
): void => {
  for (const listener of [...listeners]) {
    invokeHandler(handlerName, () => {
      listener(...args);
    });
  }
};

export const connectToEngine = (port: IEnginePort, options: EngineConnectionOptionsValue = {}): IEngineConnection => {
  const requestTimeoutMs = options.requestTimeoutMs ?? ENGINE_REQUEST_TIMEOUT_MS;
  const pendingReplies = new Map<string, PendingReplyValue>();
  const resetListeners = new Set<(epoch: string) => void>();
  const subscriptions = new Map<string, EngineSubscriptionHandlersValue>();
  const statusListeners = new Set<(status: EngineConnectionStatusValue) => void>();
  let decodeEvent: typeof import('../protocol/decodeEvent').decodeEvent | undefined;
  let waitingForEventCodec: EngineHostMessageValue[] | undefined;
  let lastStatus: EngineConnectionStatusValue | undefined;
  let isClosed = false;
  let idCounter = 0;

  const nextId = (prefix: string): string => {
    idCounter += 1;

    return `${prefix}-${String(idCounter)}`;
  };

  const postToEngine = (message: EngineClientMessageValue, transfer: Transferable[] = []): void => {
    port.postMessage(message, transfer);
  };

  const sendAbort = (requestId: string): void => {
    try {
      postToEngine({ requestId, type: 'abort' });
    }
    catch (error) {
      console.log('> EngineConnection -> sendAbort:', { error, requestId });
    }
  };

  const assertAvailable = (): void => {
    if (isClosed) {
      throw createUnavailableError('closed connection');
    }

    if (lastStatus?.state === 'unavailable') {
      throw createUnavailableError('engine unavailable');
    }
  };

  const awaitReply = async (
    message: EngineControlMessageValue | EngineRequestMessageValue,
    signal: AbortSignal | undefined,
    transfer: Transferable[] | undefined,
  ): Promise<EngineReplyMessageValue> => {
    const { requestId } = message;
    const outcome = await new Promise<EngineReplyMessageValue | { reason: unknown }>((resolve) => {
      const finish = (): void => {
        clearTimeout(timerId);
        signal?.removeEventListener('abort', handleAbort);
        pendingReplies.delete(requestId);
      };

      const fail = (reason: unknown): void => {
        finish();
        resolve({ reason });
      };

      const handleAbort = (): void => {
        fail(signal?.reason);
        sendAbort(requestId);
      };

      const handleTimeout = (): void => {
        fail(createUnavailableError('request timeout'));
        sendAbort(requestId);
      };

      const timerId = setTimeout(handleTimeout, requestTimeoutMs);

      pendingReplies.set(requestId, {
        fail,
        succeed: (reply) => {
          finish();
          resolve(reply);
        },
      });
      signal?.addEventListener('abort', handleAbort, { once: true });

      try {
        postToEngine(message, transfer);
      }
      catch (error) {
        console.log('> EngineConnection -> awaitReply:', { error, requestId });
        fail(createUnavailableError('send failed'));
      }
    });

    if ('reason' in outcome) {
      throw outcome.reason;
    }

    return outcome;
  };

  const fetchFromEngine: typeof globalThis.fetch = async (input, init) => {
    assertAvailable();

    const request = new Request(input, init);
    const { signal } = request;
    signal.throwIfAborted();
    const requestId = nextId('request');
    const { message, transfer } = await serializeRequest(request, requestId);
    signal.throwIfAborted();
    assertAvailable();

    const reply = await awaitReply(message, signal, transfer);

    if (reply.type !== 'response') {
      throw createUnavailableError('unexpected reply');
    }

    try {
      return restoreResponse(reply);
    }
    catch (error) {
      console.log('> EngineConnection -> fetchFromEngine:', { error, requestId });

      throw createUnavailableError('invalid response');
    }
  };

  const callControl = async (request: EngineControlRequestValue): Promise<EngineControlResultMessageValue> => {
    assertAvailable();

    const requestId = nextId('control');
    const reply = await awaitReply({ ...request, requestId, type: 'control' }, undefined, undefined);

    if (reply.type !== 'control_result') {
      throw createUnavailableError('unexpected reply');
    }

    return reply;
  };

  const listPersonas = async (): Promise<readonly DemoPersonaListItemValue[]> => {
    const { personas } = await callControl({ command: EngineControlCommand.LIST_PERSONAS });

    if (personas === undefined) {
      throw createUnavailableError('missing personas');
    }

    return personas;
  };

  const reset = async (): Promise<void> => {
    await callControl({ command: EngineControlCommand.RESET });
  };

  const getWorldTimeEpoch = (): string | undefined =>
    !isClosed && lastStatus?.state === 'ready' && lastStatus.timeRevision !== undefined ? lastStatus.epoch : undefined;

  const advanceWorldTime: IDemoTimeControl['advance'] = async (target) => {
    if (getWorldTimeEpoch() !== target.epoch) {
      throw createUnavailableError('stale demo world');
    }
    await callControl({ command: EngineControlCommand.ADVANCE_TIME, target });
  };

  const subscribe = (channel: string, headers: Headers, handlers: EngineSubscriptionHandlersValue): (() => void) => {
    if (isClosed) {
      return () => undefined;
    }

    const subscriptionId = nextId('subscription');
    subscriptions.set(subscriptionId, handlers);
    postToEngine({ channel, headers: Array.from(headers.entries()), subscriptionId, type: 'subscribe' });

    return () => {
      if (!subscriptions.delete(subscriptionId)) {
        return;
      }

      postToEngine({ subscriptionId, type: 'unsubscribe' });
    };
  };

  const addListener = <TListener>(listeners: Set<TListener>, listener: TListener): (() => void) => {
    listeners.add(listener);

    return () => {
      listeners.delete(listener);
    };
  };

  const onStatus = (listener: (status: EngineConnectionStatusValue) => void): (() => void) => {
    const unsubscribe = addListener(statusListeners, listener);

    if (lastStatus !== undefined) {
      const status = lastStatus;
      invokeHandler('onStatus', () => {
        listener(status);
      });
    }

    return unsubscribe;
  };

  const publishStatus = (status: EngineConnectionStatusValue): void => {
    lastStatus = status;
    notifyListeners('onStatus', statusListeners, status);
  };

  const rejectPendingReplies = (reason: string, isAbortRequested: boolean): void => {
    for (const [requestId, pending] of [...pendingReplies]) {
      pending.fail(createUnavailableError(reason));
      if (isAbortRequested) {
        sendAbort(requestId);
      }
    }
  };

  const handleHostMessage = (message: EngineHostMessageValue): void => {
    switch (message.type) {
      case 'control_result':
      case 'response':
        pendingReplies.get(message.requestId)?.succeed(message);
        break;
      case 'engine_unavailable':
        publishStatus({ reason: message.reason, state: 'unavailable' });
        rejectPendingReplies('engine unavailable', true);
        break;
      case 'events': {
        const handlers = subscriptions.get(message.subscriptionId);

        const decode = decodeEvent;
        if (handlers !== undefined && decode !== undefined) {
          invokeHandler('onEvents', () => {
            handlers.onEvents(message.events.map(decode));
          });
        }

        break;
      }
      case 'reset_done':
        notifyListeners('onReset', resetListeners, message.epoch);
        break;
      case 'status': {
        const { type: _type, ...status } = message;
        publishStatus({ ...status, state: 'ready' });
        break;
      }
      case 'subscribed': {
        const { epoch, seq } = message;
        const handlers = subscriptions.get(message.subscriptionId);

        if (handlers !== undefined) {
          invokeHandler('onSubscribed', () => {
            handlers.onSubscribed({ epoch, seq });
          });
        }

        break;
      }
      case 'subscription_denied': {
        const handlers = subscriptions.get(message.subscriptionId);

        if (handlers !== undefined) {
          invokeHandler('onDenied', () => {
            handlers.onDenied(decodeErrorDetail(message.detail));
          });
        }

        break;
      }
      case 'transport_error':
        pendingReplies.get(message.requestId)?.fail(createUnavailableError('transport error'));
        break;
    }
  };

  const drainHostMessages = (): void => {
    const messages = waitingForEventCodec;
    waitingForEventCodec = undefined;
    for (const message of messages ?? []) {
      if (isClosed) {
        return;
      }
      handleHostMessage(message);
    }
  };

  const handleMessage = (event: MessageEvent): void => {
    const message = parseEngineHostMessage(event.data);
    if (message === undefined) {
      return;
    }

    const isRealtimeMessage = message.type === 'events' || message.type === 'subscribed'
      || message.type === 'subscription_denied' || message.type === 'reset_done';
    if (!isRealtimeMessage) {
      if (message.type === 'engine_unavailable' && waitingForEventCodec !== undefined) {
        waitingForEventCodec.length = 0;
      }
      handleHostMessage(message);
    }
    else if (waitingForEventCodec !== undefined) {
      waitingForEventCodec.push(message);
    }
    else if (message.type === 'events' && decodeEvent === undefined && subscriptions.has(message.subscriptionId)) {
      waitingForEventCodec = [message];
      void import('../protocol/decodeEvent').then((codec) => {
        decodeEvent = codec.decodeEvent;
        drainHostMessages();
      }, (error: unknown) => {
        console.log('> EngineConnection -> loadEventCodec:', { error });
        drainHostMessages();
        if (!isClosed) {
          publishStatus({ reason: 'start_failed', state: 'unavailable' });
          rejectPendingReplies('the realtime decoder could not be loaded', true);
        }
      });
    }
    else {
      handleHostMessage(message);
    }
  };

  const close = (): void => {
    if (isClosed) {
      return;
    }

    isClosed = true;
    waitingForEventCodec = undefined;
    port.removeEventListener('message', handleMessage);

    rejectPendingReplies('closed connection', false);

    for (const subscriptionId of [...subscriptions.keys()]) {
      postToEngine({ subscriptionId, type: 'unsubscribe' });
    }

    subscriptions.clear();
    resetListeners.clear();
    statusListeners.clear();
  };

  port.addEventListener('message', handleMessage);
  port.start?.();

  return {
    close,
    control: {
      listPersonas,
      onReset: listener => addListener(resetListeners, listener),
      reset,
      time: {
        advance: advanceWorldTime,
        getEpoch: getWorldTimeEpoch,
      },
    },
    fetch: fetchFromEngine,
    onStatus,
    subscribe,
  };
};
