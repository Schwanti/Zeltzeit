/** Buchung bearbeiten oder löschen (FA-BUC-07, FA-BUC-08, FA-BUC-13). */
import { NotFoundError, type Id } from '@zeltzeit/core';
import { useParams } from 'react-router';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { t } from '../../i18n/index.ts';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { LoadState } from '../../ui/LoadState.tsx';
import { EntryForm } from './EntryPage.tsx';

export function EditEntryPage() {
  const entryId = (useParams()['entryId'] ?? '') as Id;
  // Die Tage des Festes liefern die gespeicherten Uhrzeiten zum Vorausfüllen (FA-BUC-13).
  const query = useLiveQuery(async (uc) => {
    const details = await uc.getEntry(entryId);
    const { days } = await uc.getFestDetails(details.fest.id);
    return { details, days };
  }, entryId);

  if (query.status === 'error' && query.error instanceof NotFoundError) {
    return <EmptyState title={t('entry.notFound')} />;
  }
  if (query.status !== 'ready') return <LoadState query={query} />;
  const { details, days } = query.data;
  return (
    <EntryForm
      key={details.entry.id}
      fest={details.fest}
      level={details.entry.shiftIds.length === 0 ? 'fest' : 'day'}
      edit={details}
      days={days}
    />
  );
}
