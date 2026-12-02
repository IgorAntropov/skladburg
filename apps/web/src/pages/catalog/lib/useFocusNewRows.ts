import type { RefObject } from 'react';

import {
  useEffect,
  useRef,
} from 'react';

export interface FocusNewRowsValue {
  expectNewRows: () => void;
  listRef: RefObject<HTMLUListElement | null>;
}

export const useFocusNewRows = (rowCount: number | undefined): FocusNewRowsValue => {
  const listRef = useRef<HTMLUListElement>(null);
  const firstNewRowIndexRef = useRef<number | undefined>(undefined);

  const expectNewRows = (): void => {
    firstNewRowIndexRef.current = rowCount;
  };

  useEffect(() => {
    const index = firstNewRowIndexRef.current;

    if (index === undefined || rowCount === undefined || rowCount <= index) {
      return;
    }

    firstNewRowIndexRef.current = undefined;
    const row = listRef.current?.children.item(index);
    const focusTarget = row?.querySelector('a') ?? row;

    if (focusTarget instanceof HTMLElement) {
      focusTarget.focus();
    }
  }, [rowCount]);

  return { expectNewRows, listRef };
};
