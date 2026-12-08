/**
 * Auswertung (Konzept, Abschnitt 6a; FA-AUS-03, FA-AUS-04): Netto über alle Jahre,
 * Jahressummen und je Jahr die Feste, sortiert nach Ø Brutto pro Tag.
 */
import { ZERO_CENT, subtractCents, type FestListItem, type Overview } from '@zeltzeit/core';
import { Link } from 'react-router';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { plural, t } from '../../i18n/index.ts';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { formatMoney } from '../../ui/format.ts';
import { LoadState } from '../../ui/LoadState.tsx';
import styles from './AuswertungPage.module.css';

export function AuswertungPage() {
  const query = useLiveQuery((uc) => uc.getOverview());
  if (query.status !== 'ready') return <LoadState query={query} />;
  if (query.data.fests.length === 0) {
    return <EmptyState title={t('reports.empty')} hint={t('reports.emptyHint')} />;
  }
  return <Report overview={query.data} />;
}

/** Feste ohne Arbeitstage stehen am Ende; sonst höchster Ø Brutto/Tag zuerst. */
function byGrossPerDay(a: FestListItem, b: FestListItem): number {
  return (b.figures.grossPerDay ?? -1) - (a.figures.grossPerDay ?? -1);
}

function Report({ overview }: { readonly overview: Overview }) {
  const { total, years, fests } = overview;
  return (
    <>
      <section className={styles['head']}>
        <p className={styles['label']}>{t('reports.total')}</p>
        <p className={styles['net']} data-testid="reports-total">
          {formatMoney(total.net, total.hasEstimates)}
        </p>
        {total.hasEstimates ? <p className={styles['muted']}>{t('common.hasEstimates')}</p> : null}
      </section>

      <dl className={styles['figures']}>
        <div>
          <dt>{t('figures.gross')}</dt>
          <dd>{formatMoney(total.gross)}</dd>
        </div>
        <div>
          <dt>{t('figures.deductions')}</dt>
          <dd>{formatMoney(subtractCents(ZERO_CENT, total.deductions))}</dd>
        </div>
        <div>
          <dt>{t('dashboard.fests')}</dt>
          <dd>{String(total.festCount)}</dd>
        </div>
      </dl>

      {years.map((year) => {
        const headingId = `report-${String(year.year)}`;
        return (
          <section key={year.year} className={styles['section']} aria-labelledby={headingId}>
            <h2
              id={headingId}
              className={styles['yearHead']}
              // Vorgelesen als „2026, 321,00 €“ statt „2026321,00 €“ (NFA-BAR-03).
              aria-label={`${String(year.year)}, ${formatMoney(year.net, year.hasEstimates)}`}
            >
              <span>{String(year.year)}</span>
              <span>{formatMoney(year.net, year.hasEstimates)}</span>
            </h2>
            <p className={styles['muted']}>
              {t('reports.yearMeta', {
                fests: plural('count.fests', year.festCount),
                gross: formatMoney(year.gross),
                deductions: formatMoney(year.deductions),
              })}
            </p>
            <ul className={styles['list']}>
              {fests
                .filter((item) => item.year === year.year)
                .sort(byGrossPerDay)
                .map(({ fest, figures }) => (
                  <li key={fest.id}>
                    <Link to={`/feste/${fest.id}`} className={styles['row']}>
                      <span className={styles['text']}>
                        <span>{fest.name}</span>
                        <span className={styles['muted']}>
                          {t('reports.festMeta', {
                            workdays: plural('figures.workdays', figures.workdays),
                            perDay:
                              figures.grossPerDay === null
                                ? t('common.none')
                                : formatMoney(figures.grossPerDay),
                          })}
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
      })}
    </>
  );
}
