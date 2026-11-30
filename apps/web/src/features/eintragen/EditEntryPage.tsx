/** Buchung bearbeiten oder löschen (FA-BUC-07, FA-BUC-08). */
import { NotFoundError, type Id } from '@zeltzeit/core';
import { useParams } from 'react-router';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { t } from '../../i18n/index.ts';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { LoadState } from '../../ui/LoadState.tsx';
import { EntryForm } from './EntryPage.tsx';

export function EditEntryPage() {
  const entryId = (useParams()['entryId'] ?? '') as Id;
  const query = useLiveQuery((uc) => uc.getEntry(entryId), entryId);

  if (query.status === 'error' && query.error instanceof NotFoundError) {
    return <EmptyState title={t('entry.notFound')} />;
  }
  if (query.status !== 'ready') return <LoadState query={query} />;
  const details = query.data;
  return (
    <EntryForm
      key={details.entry.id}
      fest={details.fest}
      level={details.entry.shiftIds.length === 0 ? 'fest' : 'day'}
      edit={details}
    />
  );
}
