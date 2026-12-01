interface ISystemNotificationWorker {
  addEventListener: <T extends keyof WorkerEventMapValue>(kind: T, listener: (event: WorkerEventMapValue[T]) => void) => void;
  clients: {
    get: (id: string) => Promise<SystemNotificationClientValue | undefined>;
    openWindow: (url: string) => Promise<unknown>;
  };
  indexedDB: IDBFactory;
  registration: ServiceWorkerRegistration;
}

interface SystemNotificationClientValue {
  focus: () => Promise<unknown>;
  id: string;
  postMessage: (message: unknown) => void;
  type: string;
  url: string;
}

interface WorkerEventMapValue {
  message: {
    data: unknown;
    ports: readonly MessagePort[];
    source: null | SystemNotificationClientValue;
    waitUntil: (task: Promise<unknown>) => void;
  };
  notificationclick: { notification: Notification; waitUntil: (task: Promise<unknown>) => void };
}

{
  const worker = globalThis as unknown as ISystemNotificationWorker;
  const postKind = 'skladburg:notification:post:v1';
  const soundKind = 'skladburg:notification:sound:v1';
  const openKind = 'skladburg:notification:open:v1';
  const tagPrefix = 'skladburg:notification:';
  const noticeStore = 'shown';
  const byTime = 'by-time';
  const maxRememberedNotices = 512;
  const confirmationTimeoutMs = 1_500;
  const deliveries = new Map<string, Promise<void>>();
  const scope = new URL(worker.registration.scope);
  const idPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/iu;

  type NotificationDeliveryValue
    = | { body: string; id: string; kind: typeof postKind; title: string }
      | { id: string; kind: typeof soundKind };

  const isId = (id: unknown): id is string => typeof id === 'string' && idPattern.test(id);

  const isAppClient = (client: null | SystemNotificationClientValue | undefined): client is SystemNotificationClientValue => {
    if (client?.type !== 'window') {
      return false;
    }

    const url = new URL(client.url);
    return url.origin === scope.origin && (url.pathname === scope.pathname || url.pathname === `${scope.pathname}index.html`);
  };

  const openNoticeDatabase = (): Promise<IDBDatabase> => new Promise((resolve, reject) => {
    const request = worker.indexedDB.open(`skladburg.notifications:${scope.pathname}`, 1);

    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(noticeStore, { keyPath: 'id' });
      store.createIndex(byTime, 'createdAt');
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('Notification history could not be opened'));
    };
  });

  const rememberOnce = async (id: string): Promise<boolean> => {
    const database = await openNoticeDatabase();

    try {
      return await new Promise((resolve, reject) => {
        const transaction = database.transaction(noticeStore, 'readwrite');
        const store = transaction.objectStore(noticeStore);
        const lookup = store.getKey(id);
        let isFirstDelivery = false;

        lookup.onsuccess = () => {
          if (lookup.result !== undefined) {
            return;
          }

          isFirstDelivery = true;
          store.add({ createdAt: Date.now(), id });
          const count = store.count();
          count.onsuccess = () => {
            if (count.result > maxRememberedNotices) {
              const oldest = store.index(byTime).openCursor();
              oldest.onsuccess = () => oldest.result?.delete();
            }
          };
        };
        transaction.oncomplete = () => {
          resolve(isFirstDelivery);
        };
        transaction.onabort = () => {
          reject(transaction.error ?? new Error('Notification history could not be updated'));
        };
      });
    }
    finally {
      database.close();
    }
  };

  const forgetNotice = async (id: string): Promise<void> => {
    const database = await openNoticeDatabase();

    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction(noticeStore, 'readwrite');
        transaction.objectStore(noticeStore).delete(id);
        transaction.oncomplete = () => {
          resolve();
        };
        transaction.onabort = () => {
          reject(transaction.error ?? new Error('Notification reservation could not be released'));
        };
      });
    }
    finally {
      database.close();
    }
  };

  const requestReply = (port: MessagePort, command: 'confirm' | 'play'): Promise<boolean | undefined> => new Promise((resolve) => {
    const cleanup = (): void => {
      clearTimeout(timeout);
      port.onmessage = null;
    };
    const timeout = setTimeout(() => {
      cleanup();
      resolve(undefined);
    }, confirmationTimeoutMs);
    port.onmessage = ({ data }: MessageEvent<unknown>): void => {
      cleanup();
      resolve(typeof data === 'boolean' ? data : undefined);
    };
    try {
      port.postMessage(command);
    }
    catch {
      cleanup();
      resolve(false);
    }
  });

  const deliverNotice = async (
    message: NotificationDeliveryValue,
    key: string,
    clientId: string,
    port: MessagePort,
  ): Promise<void> => {
    if (!await rememberOnce(key)) {
      return;
    }

    try {
      if (isAppClient(await worker.clients.get(clientId)) && await requestReply(port, 'confirm') === true) {
        if (message.kind === postKind) {
          const { body, id, title } = message;
          await worker.registration.showNotification(title, { body, data: { clientId, id }, silent: true, tag: `${tagPrefix}${id}` });
          return;
        }
        if (await requestReply(port, 'play') !== false) {
          return;
        }
      }
    }
    catch {
      await forgetNotice(key);
      return;
    }

    await forgetNotice(key);
  };

  const readDelivery = (data: unknown): NotificationDeliveryValue | undefined => {
    if (typeof data !== 'object' || data === null || !('kind' in data) || !('id' in data) || !isId(data.id)) {
      return undefined;
    }
    if (data.kind === soundKind) {
      return { id: data.id, kind: soundKind };
    }
    if (data.kind === postKind && 'title' in data && typeof data.title === 'string' && data.title.length <= 100
      && 'body' in data && typeof data.body === 'string' && data.body.length <= 200) {
      return { body: data.body, id: data.id, kind: postKind, title: data.title };
    }
    return undefined;
  };

  const openNotice = async (id: string, clientId: unknown): Promise<void> => {
    const client = typeof clientId === 'string' ? await worker.clients.get(clientId) : undefined;

    if (isAppClient(client)) {
      client.postMessage({ id, kind: openKind });
      await client.focus();
      return;
    }

    const target = new URL(scope);
    target.searchParams.set('systemNotification', id);
    await worker.clients.openWindow(target.href);
  };

  worker.addEventListener('message', (event) => {
    const { data, ports: [port], source } = event;
    const message = readDelivery(data);

    if (message === undefined || !isAppClient(source) || port === undefined) {
      return;
    }

    const key = message.kind === soundKind ? `sound:${message.id}` : message.id;
    const prev = deliveries.get(key) ?? Promise.resolve();
    const current = prev.then(() => deliverNotice(message, key, source.id, port))
      .catch(() => undefined)
      .finally(() => {
        if (deliveries.get(key) === current) {
          deliveries.delete(key);
        }

        port.postMessage('complete');
        port.close();
      });
    deliveries.set(key, current);
    event.waitUntil(current);
  });

  worker.addEventListener('notificationclick', (event) => {
    const { notification } = event;
    const data: unknown = notification.data;

    if (typeof data !== 'object' || data === null || !('id' in data) || !isId(data.id) || notification.tag !== `${tagPrefix}${data.id}`) {
      return;
    }

    notification.close();
    event.waitUntil(openNotice(data.id, 'clientId' in data ? data.clientId : undefined).catch(() => undefined));
  });
}
