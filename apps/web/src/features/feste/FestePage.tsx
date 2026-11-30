/**
 * Fest-Liste. In M1 eine einfache Liste zum Anlegen und Bearbeiten;
 * Jahresübersicht mit Summen und Filter folgt mit M2-02.
 */
import { Link } from 'react-router';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { t } from '../../i18n/index.ts';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { formatMoney } from '../../ui/format.ts';
import { LoadState } from '../../ui/LoadState.tsx';
import styles from './FestePage.module.css';
import { festStatusLabel } from './labels.ts';

export function FestePage() {
  const query = useLiveQuery((uc) => uc.getOverview());
  if (query.status !== 'ready') return <LoadState query={query} />;
  const { fests } = query.data;

  const newFest = (
    <Link to="/feste/neu" className={styles['newFest']}>
      {t('fests.newFest')}
    </Link>
  );

  if (fests.length === 0) {
    return <EmptyState title={t('fests.empty')} hint={t('fests.emptyHint')} action={newFest} />;
  }

  return (
    <section className={styles['root']}>
      <ul className={styles['list']}>
        {fests.map(({ fest, year, figures }) => (
          <li key={fest.id}>
            <Link to={`/feste/${fest.id}/bearbeiten`} className={styles['row']}>
              <span className={styles['text']}>
                <span className={styles['name']}>{fest.name}</span>
                <span className={styles['meta']}>
                  {t('fests.meta', { year, status: festStatusLabel(fest.status) })}
                </span>
              </span>
              <span className={styles['amount']}>
                {formatMoney(figures.net, figures.hasEstimates)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {newFest}
    </section>
  );
}
