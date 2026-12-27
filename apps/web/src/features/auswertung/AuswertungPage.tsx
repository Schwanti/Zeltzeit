/**
 * Auswertung (Konzept, Abschnitt 6a; FA-AUS-03, -04, -06, -07, -08). Oben die Wahl
 * „Alle | 2026 | 2025 …“, gemerkt in der Adresse (`?jahr=2026`, `&sort=netto`).
 * „Alle“: Netto gesamt, Jahre und gleiche Feste im Vergleich. Ein Jahr: Netto mit
 * Vorjahresvergleich, Rangliste der Feste und Einnahmen/Abzüge nach Art.
 */
import {
  ZERO_CENT,
  subtractCents,
  type Cent,
  type CategoryTotal,
  type Change,
  type FestComparison,
  type FestListItem,
  type Report,
  type ReportYear,
} from '@zeltzeit/core';
import { useId } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { plural, t } from '../../i18n/index.ts';
import { Chip, ChipGroup } from '../../ui/Chip.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { formatDateRange, formatDifference, formatMoney, formatPercent } from '../../ui/format.ts';
import { Chevron, Section, listStyles } from '../../ui/List.tsx';
import { LoadState } from '../../ui/LoadState.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { categoryLabel } from '../feste/labels.ts';
import styles from './AuswertungPage.module.css';

type SortKey = 'tag' | 'netto' | 'stunde';

export function AuswertungPage() {
  const query = useLiveQuery((uc) => uc.getReport(), '', { cacheAs: 'report' });
  const [params, setParams] = useSearchParams();
  if (query.status !== 'ready') return <LoadState query={query} />;
  const report = query.data;
  if (!report.total) {
    return <EmptyState title={t('reports.empty')} hint={t('reports.emptyHint')} />;
  }

  // Ein unbekanntes Jahr in der Adresse zeigt „Alle“.
  const selected = report.years.find((year) => String(year.year) === params.get('jahr')) ?? null;
  const sortParam = params.get('sort');

  const update = (next: { readonly year?: number | null; readonly sort?: SortKey }) => {
    const result = new URLSearchParams();
    const year = next.year === undefined ? selected?.year : next.year;
    if (year !== null && year !== undefined) result.set('jahr', String(year));
    const sort = next.sort ?? sortParam;
    if (sort && sort !== 'tag') result.set('sort', sort);
    setParams(result, { replace: true, preventScrollReset: true });
  };

  return (
    <>
      <ChipGroup legend={t('reports.period')}>
        <Chip
          name="report-year"
          label={t('reports.all')}
          checked={selected === null}
          onChange={() => {
            update({ year: null });
          }}
        />
        {report.years.map((year) => (
          <Chip
            key={year.year}
            name="report-year"
            label={String(year.year)}
            checked={selected?.year === year.year}
            onChange={() => {
              update({ year: year.year });
            }}
          />
        ))}
      </ChipGroup>
      {selected ? (
        <YearReport
          year={selected}
          sort={sortParam}
          onSort={(sort) => {
            update({ sort });
          }}
        />
      ) : (
        <AllYears report={report} total={report.total} />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Alle Jahre
// ---------------------------------------------------------------------------

function AllYears({
  report,
  total,
}: {
  readonly report: Report;
  readonly total: NonNullable<Report['total']>;
}) {
  return (
    <>
      <section className={styles['head']} aria-label={t('reports.total')}>
        <p className={styles['label']}>{t('reports.total')}</p>
        <p className={styles['net']} data-testid="reports-total">
          {formatMoney(total.net, total.hasEstimates)}
        </p>
        {total.hasEstimates ? <p className={styles['muted']}>{t('common.hasEstimates')}</p> : null}
      </section>

      <dl className={styles['figures']}>
        <Figure label={t('figures.gross')} value={formatMoney(total.gross)} />
        <Figure
          label={t('figures.deductions')}
          value={formatMoney(subtractCents(ZERO_CENT, total.deductions))}
        />
        <Figure label={t('dashboard.fests')} value={String(total.festCount)} />
      </dl>

      <Section id="report-years" title={t('reports.years')}>
        <ul className={listStyles['group']}>
          {report.years.map((year) => (
            <li key={year.year}>
              <Link to={`/auswertung?jahr=${String(year.year)}`} className={listStyles['row']}>
                <span className={listStyles['rowText']}>
                  <span>{String(year.year)}</span>
                  <span className={listStyles['sub']}>
                    {t('reports.yearRowMeta', {
                      fests: plural('count.fests', year.festCount),
                      workdays: plural('figures.workdays', year.workdays),
                    })}
                  </span>
                </span>
                <span className={listStyles['value']}>
                  {formatMoney(year.net, year.hasEstimates)}
                </span>
                <Chevron />
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="report-comparisons"
        title={t('reports.comparisons')}
        hint={report.comparisons.length > 0 ? t('reports.comparisonsHint') : undefined}
      >
        {report.comparisons.length === 0 ? (
          <p className={listStyles['hint']}>{t('reports.noComparisons')}</p>
        ) : (
          report.comparisons.map((comparison) => (
            <ComparisonGroup key={comparison.key} comparison={comparison} />
          ))
        )}
      </Section>
    </>
  );
}

function ComparisonGroup({ comparison }: { readonly comparison: FestComparison<FestListItem> }) {
  const latest = comparison.fests.at(-1)?.item.fest.name ?? comparison.key;
  const years = comparison.fests.map(({ item }) => item.year);
  const headingId = useId();
  return (
    <div className={styles['comparison']}>
      <h3 id={headingId} className={styles['groupTitle']}>
        {latest}
      </h3>
      <ul className={listStyles['group']} aria-labelledby={headingId}>
        {comparison.fests.map(({ item, change }) => {
          // Zweimal im selben Jahr: dann unterscheidet das Datum die Zeilen (Regel 18).
          const twice = years.filter((year) => year === item.year).length > 1;
          const label = twice
            ? (formatDateRange(item.firstDate, item.lastDate) ?? String(item.year))
            : String(item.year);
          return (
            <li key={item.fest.id}>
              <Link to={`/feste/${item.fest.id}`} className={listStyles['row']}>
                <span className={listStyles['rowText']}>
                  <span>{label}</span>
                  <span className={listStyles['sub']}>
                    {t('reports.comparisonMeta', {
                      workdays: plural('figures.workdays', item.figures.workdays),
                      net: formatMoney(item.figures.net, item.figures.hasEstimates),
                    })}
                  </span>
                </span>
                <span className={styles['stack']}>
                  <span className={listStyles['value']}>
                    {t('reports.perDayValue', {
                      amount:
                        item.figures.grossPerDay === null
                          ? t('common.none')
                          : formatMoney(item.figures.grossPerDay),
                    })}
                  </span>
                  {change ? <span className={styles['change']}>{changeText(change)}</span> : null}
                </span>
                <Chevron />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ein Jahr
// ---------------------------------------------------------------------------

function YearReport({
  year,
  sort,
  onSort,
}: {
  readonly year: ReportYear;
  readonly sort: string | null;
  readonly onSort: (sort: SortKey) => void;
}) {
  const label = String(year.year);
  return (
    <>
      <section className={styles['head']} aria-label={t('reports.yearNet', { year: label })}>
        <p className={styles['label']}>{t('reports.yearNet', { year: label })}</p>
        <p className={styles['net']} data-testid="reports-year-net">
          {formatMoney(year.net, year.hasEstimates)}
        </p>
        {year.hasEstimates ? <p className={styles['muted']}>{t('common.hasEstimates')}</p> : null}
      </section>

      <dl className={styles['figures']}>
        <Figure label={t('figures.gross')} value={formatMoney(year.gross)} />
        <Figure
          label={t('figures.deductions')}
          value={formatMoney(subtractCents(ZERO_CENT, year.deductions))}
        />
        <Figure label={t('figures.workdaysLabel')} value={String(year.workdays)} />
      </dl>

      {year.comparison ? <YearComparisonSection year={year} /> : null}
      <Ranking year={year} sort={sort} onSort={onSort} />
      <Categories year={year} />
    </>
  );
}

function YearComparisonSection({ year }: { readonly year: ReportYear }) {
  const comparison = year.comparison;
  if (!comparison) return null;
  const previous = String(year.year - 1);
  const changeRow = (
    <ValueRow
      label={t('reports.change.label')}
      value={changeText(comparison)}
      testId="reports-change"
      total
    />
  );

  if (comparison.kind === 'untilToday') {
    return (
      <Section
        id="report-comparison"
        title={t('reports.vsPrevious', { year: previous })}
        hint={t('reports.untilTodayHint')}
      >
        <ul className={listStyles['group']}>
          <ValueRow label={t('reports.untilToday')} value={formatMoney(comparison.current)} />
          <ValueRow
            label={t('reports.previousUntilToday', { year: previous })}
            value={formatMoney(comparison.previous)}
          />
          {changeRow}
        </ul>
      </Section>
    );
  }

  const { current, previous: before } = comparison;
  const money = (amount: Cent | null) => (amount === null ? t('common.none') : formatMoney(amount));
  const rows = [
    { label: t('figures.net'), now: money(current.net), then: money(before.net) },
    { label: t('figures.gross'), now: money(current.gross), then: money(before.gross) },
    {
      label: t('figures.workdaysLabel'),
      now: String(current.workdays),
      then: String(before.workdays),
    },
    {
      label: t('reports.netPerDay'),
      now: money(current.netPerDay),
      then: money(before.netPerDay),
    },
  ];
  return (
    <Section id="report-comparison" title={t('reports.vsPrevious', { year: previous })}>
      <ul className={listStyles['group']}>
        {rows.map((row) => (
          <ValueRow
            key={row.label}
            label={row.label}
            sub={t('reports.previousValue', { year: previous, value: row.then })}
            value={row.now}
          />
        ))}
        {changeRow}
      </ul>
    </Section>
  );
}

const SORT_VALUES: Record<SortKey, (item: FestListItem) => Cent | null> = {
  tag: (item) => item.figures.grossPerDay,
  netto: (item) => item.figures.net,
  stunde: (item) => item.figures.grossPerHour,
};

function Ranking({
  year,
  sort,
  onSort,
}: {
  readonly year: ReportYear;
  readonly sort: string | null;
  readonly onSort: (sort: SortKey) => void;
}) {
  // Ø/Stunde nur, wenn mindestens ein Fest vollständige Uhrzeiten hat (FA-AUS-07).
  const withHours = year.fests.some((item) => item.figures.grossPerHour !== null);
  const key: SortKey = sort === 'netto' || (sort === 'stunde' && withHours) ? sort : 'tag';
  const valueOf = SORT_VALUES[key];
  // Ohne Wert ans Ende; sonst größter Wert zuerst, bei Gleichstand nach dem ersten Tag.
  const ranked = year.fests
    .map((item, order) => ({ item, order, value: valueOf(item) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) {
        return a.value === b.value ? a.order - b.order : a.value === null ? 1 : -1;
      }
      return b.value - a.value || a.order - b.order;
    });
  const hasMissing = ranked.some((row) => row.value === null);

  const options = [
    { value: 'tag' as const, label: t('reports.sort.day'), ariaLabel: t('reports.sort.day.label') },
    { value: 'netto' as const, label: t('reports.sort.net') },
    ...(withHours
      ? [
          {
            value: 'stunde' as const,
            label: t('reports.sort.hour'),
            ariaLabel: t('reports.sort.hour.label'),
          },
        ]
      : []),
  ];

  return (
    <Section
      id="report-ranking"
      title={t('reports.ranking')}
      hint={hasMissing ? t('reports.rankingHint') : undefined}
    >
      {year.fests.length > 1 ? (
        <Segmented
          legend={t('reports.rankingBy')}
          name="report-sort"
          options={options}
          value={key}
          onChange={onSort}
        />
      ) : null}
      <ol className={listStyles['group']} data-testid="reports-ranking">
        {ranked.map(({ item, value }) => (
          <li key={item.fest.id}>
            <Link to={`/feste/${item.fest.id}`} className={listStyles['row']}>
              <span className={listStyles['rowText']}>
                <span>{item.fest.name}</span>
                <span className={listStyles['sub']}>
                  {[
                    formatDateRange(item.firstDate, item.lastDate),
                    plural('figures.workdays', item.figures.workdays),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              <span className={value === null ? listStyles['valueMuted'] : listStyles['value']}>
                {rankingValue(key, value, item.figures.hasEstimates)}
              </span>
              <Chevron />
            </Link>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/** Der Umschalter nennt die Größe (Ø/Tag, Netto, Ø/Stunde); hier steht nur der Betrag. */
function rankingValue(key: SortKey, value: Cent | null, estimated: boolean): string {
  if (value === null) return t('common.none');
  return formatMoney(value, key === 'netto' && estimated);
}

function Categories({ year }: { readonly year: ReportYear }) {
  const { income, expense, withheldTax } = year.categories;
  return (
    <>
      <Section id="report-income" title={t('reports.income')}>
        <ul className={listStyles['group']}>
          {income.map((item) => (
            <CategoryRow key={item.category} item={item} />
          ))}
          <ValueRow
            label={t('figures.gross')}
            value={formatMoney(year.gross)}
            testId="reports-income-total"
            total
          />
        </ul>
      </Section>

      <Section
        id="report-expense"
        title={t('reports.expense')}
        hint={withheldTax ? t('reports.taxHint') : undefined}
      >
        {expense.length === 0 ? (
          <p className={listStyles['hint']}>{t('reports.noExpense')}</p>
        ) : null}
        {expense.length > 0 || withheldTax ? (
          <ul className={listStyles['group']}>
            {expense.map((item) => (
              <CategoryRow key={item.category} item={item} negative />
            ))}
            {expense.length > 0 ? (
              <ValueRow
                label={t('figures.deductions')}
                value={formatMoney(subtractCents(ZERO_CENT, year.deductions))}
                testId="reports-expense-total"
                total
              />
            ) : null}
            {withheldTax ? (
              <ValueRow
                label={t('figures.withheldTax')}
                value={formatMoney(withheldTax.amount, withheldTax.hasEstimates)}
                muted
              />
            ) : null}
          </ul>
        ) : null}
      </Section>
    </>
  );
}

function CategoryRow({
  item,
  negative = false,
}: {
  readonly item: CategoryTotal;
  readonly negative?: boolean;
}) {
  const amount = negative ? subtractCents(ZERO_CENT, item.amount) : item.amount;
  return (
    <ValueRow label={categoryLabel(item.category)} value={formatMoney(amount, item.hasEstimates)} />
  );
}

// ---------------------------------------------------------------------------
// Bausteine
// ---------------------------------------------------------------------------

function Figure({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

interface ValueRowProps {
  readonly label: string;
  readonly value: string;
  readonly sub?: string;
  readonly testId?: string;
  readonly total?: boolean;
  readonly muted?: boolean;
}

function ValueRow({ label, value, sub, testId, total = false, muted = false }: ValueRowProps) {
  const className = total
    ? `${String(listStyles['row'])} ${String(listStyles['total'])}`
    : listStyles['row'];
  return (
    <li className={className}>
      <span className={listStyles['rowText']}>
        <span>{label}</span>
        {sub ? <span className={listStyles['sub']}>{sub}</span> : null}
      </span>
      <span className={muted ? listStyles['valueMuted'] : listStyles['value']} data-testid={testId}>
        {value}
      </span>
    </li>
  );
}

/** „−30,00 € (−8 %)“; ohne Prozent, wenn der vorige Wert nicht größer als 0 war. */
function changeText(change: Change): string {
  const amount = formatDifference(change.difference);
  return change.percent === null
    ? amount
    : t('reports.change', { amount, percent: formatPercent(change.percent) });
}
