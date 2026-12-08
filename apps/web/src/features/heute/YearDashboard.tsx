/**
 * Dashboard „Dein Jahr“ auf der Startseite (Konzept, Abschnitt 6a; FA-DSH-01 bis -12).
 * Listen mit Zahlen im Vordergrund, keine Kacheln. Blöcke ohne Daten entfallen.
 */
import { ZERO_CENT, subtractCents, type Cent, type Dashboard } from '@zeltzeit/core';
import { Link } from 'react-router';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { plural, t, type MessageKey } from '../../i18n/index.ts';
import { formatDay, formatDifference, formatMoney, formatPercent } from '../../ui/format.ts';
import { categoryLabel } from '../feste/labels.ts';
import styles from './YearDashboard.module.css';

export function YearDashboard() {
  const query = useLiveQuery((uc) => uc.getDashboard());
  // Das Dashboard ergänzt die Startseite; beim Laden oder bei Fehlern bleibt es leer.
  if (query.status !== 'ready' || query.data.total === null) return null;
  return <DashboardView dashboard={query.data} />;
}

function DashboardView({ dashboard }: { readonly dashboard: Dashboard }) {
  const { year, yearSummary, comparison, bestFest, bestDay, weekdays, deductions, total } =
    dashboard;
  const strongest = Math.max(...weekdays.map((w) => w.average));

  return (
    <section className={styles['root']} aria-labelledby="dashboard-title">
      <h2 id="dashboard-title" className={styles['title']}>
        {t('dashboard.title', { year })}
      </h2>

      <div className={styles['card']}>
        {yearSummary ? (
          <Link to="/auswertung" className={styles['hero']}>
            <span className={styles['label']}>{t('dashboard.netYear', { year })}</span>
            <span className={styles['heroNumber']} data-testid="dashboard-net">
              {formatMoney(yearSummary.net, yearSummary.hasEstimates)}
            </span>
            {yearSummary.hasEstimates ? (
              <span className={styles['muted']}>{t('common.hasEstimates')}</span>
            ) : null}
          </Link>
        ) : (
          <p className={styles['muted']}>{t('dashboard.noYear', { year })}</p>
        )}

        {yearSummary ? (
          <dl className={styles['figures']}>
            <div>
              <dt>{t('dashboard.fests')}</dt>
              <dd>{String(yearSummary.festCount)}</dd>
            </div>
            <div>
              <dt>{t('figures.workdaysLabel')}</dt>
              <dd>{String(yearSummary.workdays)}</dd>
            </div>
            <div>
              <dt>{t('dashboard.netPerDay')}</dt>
              <dd>
                {yearSummary.netPerDay === null
                  ? t('common.none')
                  : formatMoney(yearSummary.netPerDay)}
              </dd>
            </div>
          </dl>
        ) : null}
        {yearSummary ? (
          <MonthBars months={dashboard.months.current} today={dashboard.today} />
        ) : null}
      </div>

      <ul className={styles['list']}>
        {comparison ? (
          <Row
            to="/auswertung"
            label={t('dashboard.comparison', { year: year - 1 })}
            value={
              comparison.percent === null
                ? formatDifference(comparison.difference)
                : t('dashboard.comparisonPercent', {
                    amount: formatDifference(comparison.difference),
                    percent: formatPercent(comparison.percent),
                  })
            }
            testId="dashboard-comparison"
          />
        ) : null}
        {bestFest ? (
          <Row
            to={`/feste/${bestFest.fest.id}`}
            label={t('dashboard.bestFest')}
            meta={bestFest.fest.name}
            value={t('dashboard.bestFestValue', { amount: formatMoney(bestFest.grossPerDay) })}
          />
        ) : null}
        {bestDay ? (
          <Row
            to={`/feste/${bestDay.fest.id}`}
            label={t('dashboard.bestDay')}
            meta={t('dashboard.bestDayMeta', {
              date: formatDay(bestDay.date),
              fest: bestDay.fest.name,
            })}
            value={formatMoney(bestDay.income, bestDay.estimated)}
          />
        ) : null}
      </ul>

      {dashboard.awaitingBackPayment.length > 0 ? (
        <Block
          id="dashboard-awaiting"
          title={plural('today.awaiting', dashboard.awaitingBackPayment.length)}
        >
          {dashboard.awaitingBackPayment.map((fest) => (
            <Row key={fest.id} to={`/feste/${fest.id}`} label={fest.name} />
          ))}
        </Block>
      ) : null}

      {weekdays.length > 0 ? (
        <Block id="dashboard-weekdays" title={t('dashboard.weekdays')}>
          {weekdays.map((item) => (
            <li
              key={item.weekday}
              className={styles['row']}
              data-strongest={item.average === strongest ? 'true' : undefined}
            >
              <span className={styles['text']}>
                <span>{t(`weekday.${String(item.weekday)}` as MessageKey)}</span>
                <span className={styles['muted']}>
                  {plural('dashboard.weekdayDays', item.days)}
                  {/* Nicht nur über die Farbe erkennbar (NFA-DES-08). */}
                  {item.average === strongest ? ` · ${t('dashboard.strongestWeekday')}` : null}
                </span>
              </span>
              <span className={styles['amount']}>{formatMoney(item.average)}</span>
            </li>
          ))}
        </Block>
      ) : null}

      {deductions.length > 0 || dashboard.withheldTax > 0 ? (
        <Block id="dashboard-deductions" title={t('dashboard.deductions')}>
          {deductions.map((item) => (
            <li key={item.category} className={styles['row']}>
              <span>{categoryLabel(item.category)}</span>
              <span className={styles['amount']}>
                {formatMoney(subtractCents(ZERO_CENT, item.amount))}
              </span>
            </li>
          ))}
          {dashboard.withheldTax > 0 ? (
            <li className={styles['row']}>
              <span>{t('figures.withheldTax')}</span>
              <span className={styles['info']}>{formatMoney(dashboard.withheldTax)}</span>
            </li>
          ) : null}
        </Block>
      ) : null}

      <ul className={styles['list']}>
        <Row
          to="/auswertung"
          label={t('dashboard.total')}
          value={formatMoney(total?.net ?? ZERO_CENT, total?.hasEstimates)}
        />
      </ul>
      <Link to="/auswertung" className={styles['more']}>
        {t('dashboard.more')}
      </Link>
    </section>
  );
}

const MONTH_SHORT = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

/** Netto je Monat als schlichte Balken; der laufende Monat in der Akzentfarbe (FA-DSH-01). */
function MonthBars({
  months,
  today,
}: {
  readonly months: readonly Cent[];
  readonly today: string;
}) {
  const current = Number(today.slice(5, 7)) - 1;
  const highest = Math.max(1, ...months);
  return (
    <ol className={styles['bars']} aria-label={t('dashboard.months')}>
      {months.map((amount, index) => (
        <li
          key={index}
          className={styles['bar']}
          data-current={index === current ? 'true' : undefined}
        >
          <span
            className={styles['barFill']}
            style={{ height: `${String(Math.max(0, Math.round((amount / highest) * 100)))}%` }}
            aria-hidden="true"
          />
          <span className={styles['barLabel']} aria-hidden="true">
            {MONTH_SHORT[index]}
          </span>
          <span className="visually-hidden">
            {t('dashboard.monthValue', {
              month: t(`month.${String(index)}` as MessageKey),
              amount: formatMoney(amount),
            })}
          </span>
        </li>
      ))}
    </ol>
  );
}

interface RowProps {
  readonly to: string;
  readonly label: string;
  readonly meta?: string;
  readonly value?: string;
  readonly testId?: string;
}

function Row({ to, label, meta, value, testId }: RowProps) {
  return (
    <li>
      <Link to={to} className={styles['row']} data-testid={testId}>
        <span className={styles['text']}>
          <span>{label}</span>
          {meta ? <span className={styles['muted']}>{meta}</span> : null}
        </span>
        {value ? <span className={styles['amount']}>{value}</span> : null}
      </Link>
    </li>
  );
}

function Block({
  id,
  title,
  children,
}: {
  readonly id: string;
  readonly title: string;
  readonly children: React.ReactNode;
}) {
  return (
    <div className={styles['block']}>
      <h3 id={id} className={styles['blockTitle']}>
        {title}
      </h3>
      <ul className={styles['list']} aria-labelledby={id}>
        {children}
      </ul>
    </div>
  );
}
