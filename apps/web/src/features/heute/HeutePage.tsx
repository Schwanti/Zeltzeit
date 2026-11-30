import { t } from '../../i18n/index.ts';
import { EmptyState } from '../../ui/EmptyState.tsx';

export function HeutePage() {
  return <EmptyState title={t('today.empty')} hint={t('today.emptyHint')} />;
}
