/**
 * Startbildschirm „Heute“ (Konzept, Abschnitt 6a; FA-FEST-09, FA-APP-05, FA-ABR-04).
 * Zeigt das laufende Fest mit dem jüngsten Eintrag; andere laufende Feste lassen sich
 * mit einem Tap wählen (`?fest=<id>`).
 */
import { ZERO_CENT, subtractCents, type FestDetails, type Id } from '@zeltzeit/core';
import { Link, useSearchParams } from 'react-router';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { plural, t } from '../../i18n/index.ts';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { formatDay, formatMoney } from '../../ui/format.ts';
import { LoadState } from '../../ui/LoadState.tsx';
import styles from './HeutePage.module.css';

const RECENT_DAYS = 3;

export function HeutePage() {
  const [searchParams] = useSearchParams();
  const preferred = searchParams.get('fest') ?? undefined;
  const query = useLiveQuery((uc) => uc.getToday(preferred as Id | undefined), preferred);

  if (query.status !== 'ready') return <LoadState query={query} />;
  const { current, otherRunning, awaitingBackPayment } = query.data;

  return (
    <>
      {current ? (
        <CurrentFest details={current} />
      ) : (
        <EmptyState
          title={t('today.empty')}
          hint={t('today.emptyHint')}
          action={
            <Link to="/feste/neu" className={styles['primaryLink']}>
              {t('today.newFest')}
            </Link>
          }
        />
      )}

      {otherRunning.length > 0 ? (
        <section className={styles['section']} aria-labelledby="other-running">
          <h2 id="other-running" className={styles['sectionTitle']}>
            {t('today.otherRunning')}
          </h2>
          <ul className={styles['list']}>
            {otherRunning.map((fest) => (
              <li key={fest.id}>
                <Link to={`/?fest=${fest.id}`} className={styles['rowLink']}>
                  {fest.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {awaitingBackPayment > 0 ? (
        <section className={styles['section']}>
          <Link to="/feste" className={styles['notice']}>
            {plural('today.awaiting', awaitingBackPayment)}
          </Link>
        </section>
      ) : null}
    </>
  );
}

function CurrentFest({ details }: { readonly details: FestDetails }) {
  const { fest, figures, days } = details;
  const firstDay = days[0];
  const since = firstDay ? t('today.since', { date: formatDay(firstDay.date) }) : null;
  const workdays = plural('figures.workdays', figures.workdays);
  const recent = days.slice(-RECENT_DAYS).reverse();

  return (
    <>
      <section className={styles['hero']}>
        <h2 className={styles['festName']}>
          <Link to={`/feste/${fest.id}`} className={styles['festLink']}>
            {fest.name}
          </Link>
        </h2>
        <p className={styles['muted']}>{since ? t('today.meta', { since, workdays }) : workdays}</p>
        <p className={styles['label']}>{t('figures.grossSoFar')}</p>
        <p className={styles['hero-number']} data-testid="gross">
          {formatMoney(figures.gross, figures.hasEstimates)}
        </p>
        {figures.hasEstimates ? (
          <p className={styles['muted']}>{t('common.hasEstimates')}</p>
        ) : null}
      </section>

      <dl className={styles['figures']}>
        <div>
          <dt>{t('figures.grossPerDay')}</dt>
          <dd>
            {figures.grossPerDay === null ? t('common.none') : formatMoney(figures.grossPerDay)}
          </dd>
        </div>
        <div>
          <dt>{t('figures.net')}</dt>
          <dd>{formatMoney(figures.net)}</dd>
        </div>
        <div>
          <dt>{t('figures.deductions')}</dt>
          <dd>{formatMoney(subtractCents(ZERO_CENT, figures.deductions))}</dd>
        </div>
      </dl>

      <section className={styles['section']} aria-labelledby="recent-days">
        <h2 id="recent-days" className={styles['sectionTitle']}>
          {t('today.recentDays')}
        </h2>
        {recent.length === 0 ? (
          <p className={styles['muted']}>{t('today.noDays')}</p>
        ) : (
          <ul className={styles['list']}>
            {recent.map((day) => (
              <li key={day.shiftId} className={styles['row']}>
                <span>{formatDay(day.date)}</span>
                <span className={styles['amount']}>
                  {formatMoney(day.income, day.hasEstimates)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${String(styles['section'])} ${String(styles['secondaryActions'])}`}>
        <Link to={`/feste/${fest.id}/posten`} className={styles['secondaryLink']}>
          {t('today.addFestEntry')}
        </Link>
        <Link to={`/feste/${fest.id}/bearbeiten`} className={styles['secondaryLink']}>
          {t('today.editFest')}
        </Link>
      </section>

      {/* Hauptaktion unten, mit dem Daumen erreichbar (NFA-BED-01, FA-BUC-01). */}
      <div className={styles['primaryAction']}>
        <Link to={`/feste/${fest.id}/eintragen`} className={styles['primaryLink']}>
          {t('today.addShift')}
        </Link>
      </div>
    </>
  );
}
