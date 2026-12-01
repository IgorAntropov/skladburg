export const removeDocumentSearchParam = (target: Window, key: string): void => {
  const url = new URL(target.location.href);

  if (!url.searchParams.has(key)) {
    return;
  }

  url.searchParams.delete(key);
  const state: unknown = target.history.state;
  target.history.replaceState(state, '', url);
};
