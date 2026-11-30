import { t } from '../i18n/index.ts';
import { EmptyState } from './EmptyState.tsx';

/** Anzeige während des Ladens oder bei einem Ladefehler. */
export function LoadState({ query }: { readonly query: { readonly status: 'loading' | 'error' } }) {
  return query.status === 'loading' ? (
    <p className="visually-hidden" role="status">
      {t('common.loading')}
    </p>
  ) : (
    <EmptyState title={t('common.loadError')} />
  );
}
