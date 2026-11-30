import { t } from '../../i18n/index.ts';
import { EmptyState } from '../../ui/EmptyState.tsx';

export function AuswertungPage() {
  return <EmptyState title={t('reports.empty')} hint={t('reports.emptyHint')} />;
}
