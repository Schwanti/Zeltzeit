/**
 * Auswahl von unten (Bottom Sheet) mit dem nativen <dialog> (ADR 0003): Fokus bleibt
 * im Blatt, Escape und „Fertig“ schließen es. Für die Wahl der Kategorie.
 */
import { useId, type ReactNode } from 'react';
import { t } from '../i18n/index.ts';
import styles from './Sheet.module.css';
import { useModal } from './useModal.ts';

interface SheetProps {
  readonly title: string;
  readonly onClose: () => void;
  /** Inhalt; `close` schließt das Blatt nach einer Auswahl mit Ausblenden. */
  readonly children: (close: () => void) => ReactNode;
}

export function Sheet({ title, onClose, children }: SheetProps) {
  const { ref, close } = useModal(onClose);
  const titleId = useId();

  return (
    <dialog
      ref={ref}
      className={styles['sheet']}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className={styles['head']}>
        <h2 id={titleId} className={styles['title']}>
          {title}
        </h2>
        <button type="button" className={styles['done']} onClick={close}>
          {t('common.done')}
        </button>
      </div>
      {children(close)}
    </dialog>
  );
}
