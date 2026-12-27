/**
 * Dashboard „Dein Jahr“ auf der Startseite (Konzept, Abschnitt 6a; FA-DSH-01 bis -13).
 * Listen mit Zahlen im Vordergrund, keine Kacheln. Blöcke ohne Daten entfallen.
 */
import {
  ZERO_CENT,
  subtractCents,
  type Cent,
  type Dashboard,
  type DashboardFest,
} from '@zeltzeit/core';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { plural, t, type MessageKey } from '../../i18n/index.ts';
import { formatDay, formatDifference, formatMoney, formatPercent } from '../../ui/format.ts';
import { categoryLabel } from '../feste/labels.ts';
import { seriesOf, type Series } from './festSeries.ts';
import styles from './YearDashboard.module.css';

export function YearDashboard() {
  const query = useLiveQuery((uc) => uc.getDashboard(), '', { cacheAs: 'dashboard' });
  // Das Dashboard ergänzt die Startseite; beim Laden oder bei Fehlern bleibt es leer.
  if (query.status !== 'ready' || query.data.total === null) return null;
  return <DashboardView dashboard={query.data} />;
}

function DashboardView({ dashboard }: { readonly dashboard: Dashboard }) {
  const { year, yearSummary, comparison, bestFest, bestDay, weekdays, deductions, total } =
    dashboard;
  const strongest = Math.max(...weekdays.map((w) => w.average));
  const series = seriesOf(dashboard.fests);
  // Hervorgehobenes Fest nach einem Tipp auf einen Balken (FA-DSH-13); null = alle gleich.
  const [focused, setFocused] = useState<string | null>(null);
  const focusedFest = dashboard.fests.find((item) => item.fest.id === focused) ?? null;

  return (
    <section className={styles['root']} aria-labelledby="dashboard-title">
      <h2 id="dashboard-title" className={styles['title']}>
        {t('dashboard.title', { year })}
      </h2>

      <div className={styles['card']}>
        {yearSummary ? (
          <Link to={`/auswertung?jahr=${String(year)}`} className={styles['hero']}>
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
          <p className={styles['summary']} data-testid="dashboard-summary">
            {summaryText(yearSummary)}
          </p>
        ) : null}
        {yearSummary ? (
          <MonthBars
            months={dashboard.months.current}
            fests={dashboard.fests}
            series={series}
            today={dashboard.today}
            focused={focusedFest?.fest.id ?? null}
            onFocus={setFocused}
          />
        ) : null}
        {dashboard.fests.length > 0 ? (
          <FestList
            fests={dashboard.fests}
            series={series}
            year={year}
            focused={focusedFest?.fest.id ?? null}
            onClear={() => {
              setFocused(null);
            }}
          />
        ) : null}
      </div>

      <ul className={styles['list']}>
        {comparison ? (
          <Row
            to={`/auswertung?jahr=${String(year)}`}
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

function summaryText(summary: NonNullable<Dashboard['yearSummary']>): string {
  const fests = plural('dashboard.festCount', summary.festCount);
  const days = plural('dashboard.workdayCount', summary.workdays);
  return summary.netPerDay === null
    ? t('dashboard.summaryShort', { fests, days })
    : t('dashboard.summary', { fests, days, perDay: formatMoney(summary.netPerDay) });
}

/** Laufend, Nachzahlung offen oder Monat des ersten Tages, dazu die Arbeitstage. */
function festMeta(item: DashboardFest): string {
  const state =
    item.fest.status === 'closed' && item.firstDate !== null
      ? t(`month.${String(Number(item.firstDate.slice(5, 7)) - 1)}` as MessageKey)
      : t(`festStatus.${item.fest.status}` as MessageKey);
  return item.workdays > 0
    ? t('dashboard.festMeta', { state, days: plural('dashboard.festDays', item.workdays) })
    : state;
}

/**
 * Feste des Jahres nach dem ersten Tag (FA-DSH-13); jede Zeile führt zum Fest. Ist ein Fest
 * hervorgehoben, treten die anderen Zeilen zurück und „Alle Feste“ hebt das wieder auf.
 */
function FestList({
  fests,
  series,
  year,
  focused,
  onClear,
}: {
  readonly fests: readonly DashboardFest[];
  readonly series: ReadonlyMap<string, Series>;
  readonly year: number;
  readonly focused: string | null;
  readonly onClear: () => void;
}) {
  const focusedRow = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    // Die hervorgehobene Zeile ins Bild holen, falls sie unter dem Rand liegt.
    // jsdom kennt scrollIntoView nicht, daher die Prüfung.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    focusedRow.current?.scrollIntoView?.({ block: 'nearest' });
  }, [focused]);
  return (
    <div className={styles['festsBlock']}>
      {focused ? (
        <button type="button" className={styles['clear']} onClick={onClear}>
          {t('dashboard.allFests')}
        </button>
      ) : null}
      <ul
        className={styles['fests']}
        aria-label={t('dashboard.festsOfYear', { year })}
        data-focus={focused ? 'true' : undefined}
      >
        {fests.map((item) => {
          const isFocused = item.fest.id === focused;
          return (
            <li key={item.fest.id} data-focused={isFocused ? 'true' : undefined}>
              <Link
                to={`/feste/${item.fest.id}`}
                className={styles['festRow']}
                aria-current={isFocused ? 'true' : undefined}
                ref={isFocused ? focusedRow : undefined}
              >
                <span
                  className={styles['swatch']}
                  data-series={series.get(item.fest.id)}
                  aria-hidden="true"
                />
                <span className={styles['text']}>
                  <span>{item.fest.name}</span>
                  <span className={styles['muted']}>{festMeta(item)}</span>
                </span>
                <span className={styles['amount']}>{formatMoney(item.net, item.hasEstimates)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const MONTH_SHORT = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

/**
 * Netto je Monat als Balken, nach Fest aufgeteilt (FA-DSH-05, FA-DSH-13). Die Balkenhöhe ist
 * das Netto des Monats; die Abschnitte teilen sie im Verhältnis der Feste auf. Ein Rest aus
 * Festen anderer Jahre bleibt neutral. Der Wert steht für Screenreader als Text daneben.
 *
 * Ein Tipp auf einen Balken hebt das Fest darunter hervor: den getroffenen Abschnitt, sonst
 * das größte Fest des Monats. Ein weiterer Tipp geht zum nächsten Fest desselben Monats und
 * hebt nach dem letzten die Hervorhebung wieder auf.
 */
function MonthBars({
  months,
  fests,
  series,
  today,
  focused,
  onFocus,
}: {
  readonly months: readonly Cent[];
  readonly fests: readonly DashboardFest[];
  readonly series: ReadonlyMap<string, Series>;
  readonly today: string;
  readonly focused: string | null;
  readonly onFocus: (festId: string | null) => void;
}) {
  const current = Number(today.slice(5, 7)) - 1;
  const highest = Math.max(1, ...months);
  // Unten das früheste Fest, darüber die späteren.
  const stack = [...fests].sort((a, b) =>
    (a.firstDate ?? '9999').localeCompare(b.firstDate ?? '9999'),
  );
  const names = new Map(fests.map((item) => [item.fest.id, item.fest.name]));
  return (
    <ol
      className={styles['bars']}
      aria-label={t('dashboard.months')}
      data-focus={focused ? 'true' : undefined}
    >
      {months.map((amount, index) => {
        const parts = stack
          .map((item) => ({ id: item.fest.id, value: Math.max(0, item.months[index] ?? 0) }))
          .filter((part) => part.value > 0);
        const covered = parts.reduce((sum, part) => sum + part.value, 0);
        const rest = Math.max(0, amount - covered);
        const height = Math.max(0, Math.round((amount / highest) * 100));
        const fill = (
          <span
            className={styles['barFill']}
            style={{ height: `${String(height)}%` }}
            aria-hidden="true"
          >
            {rest > 0 ? <span className={styles['segment']} style={{ flexGrow: rest }} /> : null}
            {[...parts].reverse().map((part) => (
              <span
                key={part.id}
                className={styles['segment']}
                data-series={series.get(part.id)}
                data-fest={part.id}
                data-dimmed={focused !== null && focused !== part.id ? 'true' : undefined}
                style={{ flexGrow: part.value }}
              />
            ))}
          </span>
        );
        const label = (
          <>
            <span className={styles['barLabel']} aria-hidden="true">
              {MONTH_SHORT[index]}
            </span>
            <span className="visually-hidden">
              {t('dashboard.monthValue', {
                month: t(`month.${String(index)}` as MessageKey),
                amount: formatMoney(amount),
              })}
            </span>
          </>
        );
        return (
          <li
            key={index}
            className={styles['bar']}
            data-current={index === current ? 'true' : undefined}
          >
            {parts.length > 0 ? (
              <button
                type="button"
                className={styles['barButton']}
                aria-pressed={parts.some((part) => part.id === focused)}
                onClick={(event) => {
                  onFocus(nextFocus(parts, focused, event.target));
                }}
              >
                {fill}
                {label}
                <span className="visually-hidden">
                  {parts.map((part) => names.get(part.id)).join(', ')}
                </span>
              </button>
            ) : (
              <>
                {fill}
                {label}
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Welches Fest nach einem Tipp auf einen Monatsbalken hervorgehoben ist (siehe MonthBars). */
function nextFocus(
  parts: readonly { readonly id: string; readonly value: number }[],
  focused: string | null,
  target: EventTarget,
): string | null {
  const hit =
    target instanceof Element ? target.closest('[data-fest]')?.getAttribute('data-fest') : null;
  if (hit && hit !== focused) return hit;
  const position = parts.findIndex((part) => part.id === focused);
  if (position >= 0) return parts[position + 1]?.id ?? null;
  return parts.reduce((largest, part) => (part.value > largest.value ? part : largest)).id;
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
