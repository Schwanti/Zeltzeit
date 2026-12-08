/**
 * Nach einem gescheiterten Absenden springt der Fokus auf das erste Feld mit Fehler
 * (NFA-BED-05): Die Tastatur bleibt dort, wo korrigiert werden muss.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export function useFocusFirstError() {
  const formRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);

  // Erst nach dem Rendern: Dann trägt das Feld schon `aria-invalid`.
  useEffect(() => {
    if (attempt === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [attempt]);

  const focusFirstError = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);

  return { formRef, focusFirstError };
}
