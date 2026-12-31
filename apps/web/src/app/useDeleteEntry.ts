/** Buchung löschen und 5 Sekunden „Rückgängig“ anbieten (FA-BUC-08). */
import type { Id } from '@zeltzeit/core';
import { t } from '../i18n/index.ts';
import { useToast } from './Toast.tsx';
import { useUseCases } from './UseCasesContext.tsx';

export function useDeleteEntry(): (entryId: Id, text?: string) => Promise<void> {
  const useCases = useUseCases();
  const showToast = useToast();
  return async (entryId, text = t('toast.entryDeleted')) => {
    await useCases.deleteEntry(entryId);
    showToast({
      text,
      action: {
        label: t('toast.undo'),
        onSelect: () => {
          void useCases.restoreEntry(entryId);
        },
      },
    });
  };
}
