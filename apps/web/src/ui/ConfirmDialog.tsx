/**
 * Modale Rückfrage mit dem nativen <dialog> (ADR 0003): Fokus bleibt im Dialog,
 * Escape bricht ab. Für Entscheidungen wie „Fest beenden“ oder „Fest löschen“.
 */
import { useId, type ReactNode } from 'react';
import { t } from '../i18n/index.ts';
import { Button } from './Button.tsx';
import styles from './ConfirmDialog.module.css';
import { useModal } from './useModal.ts';

export interface DialogAction {
  readonly label: string;
  readonly variant?: 'primary' | 'secondary';
  readonly onSelect: () => void;
  readonly disabled?: boolean;
}

interface ConfirmDialogProps {
  readonly title: string;
  readonly message: string;
  readonly actions: readonly DialogAction[];
  readonly onCancel: () => void;
  /** Zusätzlicher Inhalt unter der Nachricht, z. B. ein Eingabefeld zur Bestätigung. */
  readonly children?: ReactNode;
}

export function ConfirmDialog({ title, message, actions, onCancel, children }: ConfirmDialogProps) {
  const { ref, close } = useModal(onCancel);
  const titleId = useId();

  return (
    <dialog
      ref={ref}
      className={styles['dialog']}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <h2 id={titleId} className={styles['title']}>
        {title}
      </h2>
      <p className={styles['message']}>{message}</p>
      {children}
      <div className={styles['actions']}>
        {actions.map((action) => (
          <Button
            key={action.label}
            variant={action.variant ?? 'secondary'}
            fullWidth
            disabled={action.disabled}
            onClick={action.onSelect}
          >
            {action.label}
          </Button>
        ))}
        <button type="button" className={styles['cancel']} onClick={close}>
          {t('common.cancel')}
        </button>
      </div>
    </dialog>
  );
}
