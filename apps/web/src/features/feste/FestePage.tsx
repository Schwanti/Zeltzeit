/**
 * Fest-Liste nach Jahren mit Jahressumme (FA-AUS-03) und Filter „Nachzahlung offen“
 * (FA-ABR-04). Der Filter steht in der Adresse (`?filter=offen`), damit Links von der
 * Startseite direkt dorthin führen.
 */
import type { FestListItem, YearSummary } from '@zeltzeit/core';
import { Link, useSearchParams } from 'react-router';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { t } from '../../i18n/index.ts';
import { Chip, ChipGroup } from '../../ui/Chip.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { formatMoney } from '../../ui/format.ts';
import { LoadState } from '../../ui/LoadState.tsx';
import styles from './FestePage.module.css';
import { festStatusLabel } from './labels.ts';

export function FestePage() {
  const query = useLiveQuery((uc) => uc.getOverview());
  const [searchParams, setSearchParams] = useSearchParams();
  const onlyAwaiting = searchParams.get('filter') === 'offen';

  if (query.status !== 'ready') return <LoadState query={query} />;
  const { fests, years } = query.data;

  const newFest = (
    <Link to="/feste/neu" className={styles['newFest']}>
      {t('fests.newFest')}
    </Link>
  );

  if (fests.length === 0) {
    return <EmptyState title={t('fests.empty')} hint={t('fests.emptyHint')} action={newFest} />;
  }

  const visible = onlyAwaiting
    ? fests.filter((item) => item.fest.status === 'awaiting_back_payment')
    : fests;

  return (
    <section className={styles['root']}>
      <ChipGroup legend={t('fests.filter')}>
        <Chip
          name="filter"
          checked={!onlyAwaiting}
          onChange={() => {
            setSearchParams({}, { replace: true });
          }}
          label={t('fests.filterAll')}
        />
        <Chip
          name="filter"
          checked={onlyAwaiting}
          onChange={() => {
            setSearchParams({ filter: 'offen' }, { replace: true });
          }}
          label={t('fests.filterAwaiting')}
        />
      </ChipGroup>

      {visible.length === 0 ? <p className={styles['meta']}>{t('fests.noneAwaiting')}</p> : null}

      {years.map((summary) => (
        <YearGroup
          key={summary.year}
          summary={summary}
          showSum={!onlyAwaiting}
          items={visible.filter((item) => item.year === summary.year)}
        />
      ))}
      {newFest}
    </section>
  );
}

interface YearGroupProps {
  readonly summary: YearSummary;
  readonly items: readonly FestListItem[];
  /** Die Jahressumme gilt für alle Feste, im Filter wäre sie irreführend. */
  readonly showSum: boolean;
}

function YearGroup({ summary, items, showSum }: YearGroupProps) {
  if (items.length === 0) return null;
  const headingId = `year-${String(summary.year)}`;
  return (
    <section aria-labelledby={headingId}>
      <h2
        id={headingId}
        className={styles['yearHead']}
        // Vorgelesen als „2026, 321,00 €“ statt „2026321,00 €“ (NFA-BAR-03).
        aria-label={
          showSum
            ? `${String(summary.year)}, ${formatMoney(summary.net, summary.hasEstimates)}`
            : undefined
        }
      >
        <span>{String(summary.year)}</span>
        {showSum ? <span>{formatMoney(summary.net, summary.hasEstimates)}</span> : null}
      </h2>
      <ul className={styles['list']}>
        {items.map(({ fest, year, figures }) => (
          <li key={fest.id}>
            <Link to={`/feste/${fest.id}`} className={styles['row']}>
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
    </section>
  );
}
