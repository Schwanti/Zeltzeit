/** Seiten „Neues Fest“ und „Fest bearbeiten“ (FA-FEST-01, FA-FEST-02). */
import { NotFoundError, type Id } from '@zeltzeit/core';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useUseCases } from '../../app/UseCasesContext.tsx';
import { t } from '../../i18n/index.ts';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { LoadState } from '../../ui/LoadState.tsx';
import { FestForm } from './FestForm.tsx';

/**
 * Neues Fest; mit `?vorlage=<id>` sind die Angaben eines früheren Festes eingesetzt
 * (FA-FEST-12, Regel 23). Eine unbekannte Vorlage ergibt ein leeres Formular.
 */
export function NewFestPage() {
  const useCases = useUseCases();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const templateId = params.get('vorlage');
  const query = useLiveQuery(
    async (uc) => ({
      settings: await uc.getSettings(),
      template: templateId
        ? await uc.getFestTemplate(templateId as Id).catch((error: unknown) => {
            if (error instanceof NotFoundError) return null;
            throw error;
          })
        : null,
    }),
    templateId ?? '',
  );
  if (query.status !== 'ready') return <LoadState query={query} />;
  const { settings, template } = query.data;
  return (
    <FestForm
      key={templateId ?? 'neu'}
      {...(template ? { initial: template } : {})}
      defaultPayModel={settings.defaultPayModel}
      submitLabel={t('festForm.create')}
      onSubmit={async (input) => {
        // Der gemerkte Stundenlohn kommt aus der Vorlage mit (Regel 23).
        const fest = await useCases.createFest({
          ...input,
          hourlyRate: template?.hourlyRate ?? null,
        });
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
