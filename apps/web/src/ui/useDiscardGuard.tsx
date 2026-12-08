/**
 * Keine Datenverluste durch Abbrechen (NFA-BED-04): Solange ein Formular ungespeicherte
 * Eingaben hat, fragt die App vor dem Verlassen nach. Gilt für Zurück, Navigation und
 * das Schließen des Tabs.
 */
import { useCallback, useRef, type ReactNode } from 'react';
import { useBeforeUnload, useBlocker } from 'react-router';
import { t } from '../i18n/index.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';

interface DiscardGuard {
  /** Rückfrage, solange eine Navigation angehalten ist; sonst `null`. */
  readonly dialog: ReactNode;
  /** Vor dem gewollten Verlassen aufrufen, z. B. nach dem Speichern. */
  readonly leave: () => void;
  /** Hebt `leave` wieder auf, z. B. wenn das Speichern scheitert. */
  readonly stay: () => void;
}

export function useDiscardGuard(dirty: boolean): DiscardGuard {
  // Ref statt State: Nach dem Speichern wird sofort navigiert, vor dem nächsten Rendern.
  const leaving = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname,
  );
  useBeforeUnload(
    useCallback(
      (event: BeforeUnloadEvent) => {
        if (dirty && !leaving.current) event.preventDefault();
      },
      [dirty],
    ),
  );

  const dialog =
    blocker.state === 'blocked' ? (
      <ConfirmDialog
        title={t('discard.title')}
        message={t('discard.message')}
        actions={[
          {
            label: t('discard.confirm'),
            onSelect: () => {
              blocker.proceed();
            },
          },
        ]}
        onCancel={() => {
          blocker.reset();
        }}
      />
    ) : null;

  return {
    dialog,
    leave: () => {
      leaving.current = true;
    },
    stay: () => {
      leaving.current = false;
    },
  };
}
