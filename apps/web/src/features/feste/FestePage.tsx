import { t } from '../../i18n/index.ts';
import { EmptyState } from '../../ui/EmptyState.tsx';

export function FestePage() {
  return <EmptyState title={t('fests.empty')} hint={t('fests.emptyHint')} />;
}
