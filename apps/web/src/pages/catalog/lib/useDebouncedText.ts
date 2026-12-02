import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

export interface DebouncedTextValue {
  appliedText: string;
  applyText: (text: string) => void;
  reset: () => void;
  setText: (text: string) => void;
}

export const useDebouncedText = (delayMs: number): DebouncedTextValue => {
  const [appliedText, setAppliedText] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const cancelPending = useCallback((): void => {
    clearTimeout(timerRef.current);
    timerRef.current = undefined;
  }, []);

  const setText = useCallback((text: string): void => {
    cancelPending();
    timerRef.current = setTimeout(() => {
      timerRef.current = undefined;
      setAppliedText(text);
    }, delayMs);
  }, [cancelPending, delayMs]);

  const applyText = useCallback((text: string): void => {
    cancelPending();
    setAppliedText(text);
  }, [cancelPending]);

  const reset = useCallback((): void => {
    applyText('');
  }, [applyText]);

  useEffect(() => cancelPending, [cancelPending]);

  return { appliedText, applyText, reset, setText };
};
