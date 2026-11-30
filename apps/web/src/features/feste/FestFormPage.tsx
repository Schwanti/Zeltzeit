/** Seiten „Neues Fest“ und „Fest bearbeiten“ (FA-FEST-01, FA-FEST-02). */
import { NotFoundError, type Id } from '@zeltzeit/core';
import { useNavigate, useParams } from 'react-router';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useUseCases } from '../../app/UseCasesContext.tsx';
import { t } from '../../i18n/index.ts';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { LoadState } from '../../ui/LoadState.tsx';
import { FestForm } from './FestForm.tsx';

export function NewFestPage() {
  const useCases = useUseCases();
  const navigate = useNavigate();
  const settings = useLiveQuery((uc) => uc.getSettings());
  if (settings.status !== 'ready') return <LoadState query={settings} />;
  return (
    <FestForm
      defaultPayModel={settings.data.defaultPayModel}
      submitLabel={t('festForm.create')}
      onSubmit={async (input) => {
        const fest = await useCases.createFest(input);
        // Danach direkt auf „Heute“ mit dem neuen Fest (Konzept, Abschnitt 6a).
        await navigate(`/?fest=${fest.id}`);
      }}
    />
  );
}

export function EditFestPage() {
  const useCases = useUseCases();
  const navigate = useNavigate();
  const festId = (useParams()['festId'] ?? '') as Id;
  const query = useLiveQuery((uc) => uc.getFestDetails(festId), festId);

  if (query.status === 'error' && query.error instanceof NotFoundError) {
    return <EmptyState title={t('festForm.notFound')} />;
  }
  if (query.status !== 'ready') return <LoadState query={query} />;

  const { fest } = query.data;
  return (
    <FestForm
      key={fest.id}
      initial={fest}
      submitLabel={t('festForm.save')}
      onSubmit={async (input) => {
        await useCases.updateFest(fest.id, input);
        await navigate(`/?fest=${fest.id}`);
      }}
    />
  );
}
