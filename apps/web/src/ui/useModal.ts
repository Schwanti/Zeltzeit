/**
 * Gemeinsames Verhalten von Blatt und Rückfrage mit dem nativen <dialog> (ADR 0003):
 * öffnet beim Einblenden und blendet beim Schließen erst aus, bevor `onClose` läuft. Die
 * Seite dahinter ist dabei sofort wieder bedienbar.
 */
import { useEffect, useRef, type RefObject } from 'react';
import { afterAnimations } from './afterAnimations.ts';

export function useModal(onClose: () => void): {
  readonly ref: RefObject<HTMLDialogElement | null>;
  readonly close: () => void;
} {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  const close = () => {
    const dialog = ref.current;
    if (!dialog || dialog.dataset['closing']) return;
    dialog.dataset['closing'] = 'true';
    // `close()` gibt die Seite und den Fokus frei. Danach steht der Dialog nur noch als Bild
    // da, bis er ausgeblendet ist (`open` als Attribut: sichtbar, aber nicht modal).
    dialog.close();
    dialog.inert = true;
    dialog.setAttribute('open', '');
    afterAnimations(dialog, () => {
      if (dialog.isConnected) onClose();
    });
  };

  return { ref, close };
}
