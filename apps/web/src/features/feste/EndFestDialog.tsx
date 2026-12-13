/**
 * „Fest beenden“ mit der Frage nach der Nachzahlung (Konzept, Abschnitt 4; FA-FEST-04).
 * Im Fest-Detail und beim Vorschlag auf „Heute“ (FA-FEST-07).
 */
import type { Fest } from '@zeltzeit/core';
import { useToast } from '../../app/Toast.tsx';
import { useUseCases } from '../../app/UseCasesContext.tsx';
import { t } from '../../i18n/index.ts';
import { ConfirmDialog } from '../../ui/ConfirmDialog.tsx';

interface EndFestDialogProps {
  readonly fest: Fest;
  readonly onClose: () => void;
}

export function EndFestDialog({ fest, onClose }: EndFestDialogProps) {
  const useCases = useUseCases();
  const showToast = useToast();

  const end = async (expectsBackPayment: boolean) => {
    onClose();
    await useCases.changeFestStatus(fest.id, { type: 'end', expectsBackPayment });
    showToast({ text: t(expectsBackPayment ? 'toast.awaiting' : 'toast.festClosed') });
  };

  return (
    <ConfirmDialog
      title={t('festDetail.end')}
      message={t('festDetail.endQuestion', { name: fest.name })}
      actions={[
        {
          label: t('festDetail.endYes'),
          variant: 'primary',
          onSelect: () => void end(true),
        },
        { label: t('festDetail.endNo'), onSelect: () => void end(false) },
      ]}
      onCancel={onClose}
    />
  );
}
