import { t } from '../../i18n/index.ts';
import { EmptyState } from '../../ui/EmptyState.tsx';

export function EinstellungenPage() {
  return <EmptyState title={t('settings.empty')} hint={t('settings.emptyHint')} />;
}
