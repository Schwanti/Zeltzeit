/**
 * Fest-Liste nach Jahren mit Jahressumme (FA-AUS-03), Filter „Nachzahlung offen“
 * (FA-ABR-04) und Suche (FA-FEST-13). Filter und Suchtext stehen in der Adresse
 * (`?filter=offen&q=…`), damit Links von der Startseite direkt dorthin führen und die
 * Suche nach dem Öffnen eines Festes beim Zurückgehen erhalten bleibt.
 */
import { X } from 'lucide-react';
import { useRef } from 'react';
import { matchFestSearch, type FestListItem, type YearSummary } from '@zeltzeit/core';
import { Link, useSearchParams } from 'react-router';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { t } from '../../i18n/index.ts';
import { Chip, ChipGroup } from '../../ui/Chip.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { formatDateRange, formatMoney } from '../../ui/format.ts';
import { LoadState } from '../../ui/LoadState.tsx';
import styles from './FestePage.module.css';
import { festStatusLabel } from './labels.ts';

export function FestePage() {
  const query = useLiveQuery((uc) => uc.getOverview(), '', { cacheAs: 'overview' });
  const [searchParams, setSearchParams] = useSearchParams();
  const searchRef = useRef<HTMLInputElement>(null);
  const onlyAwaiting = searchParams.get('filter') === 'offen';
  const search = searchParams.get('q') ?? '';
  const searching = search.trim() !== '';

  /** Ändert Filter oder Suche, ohne den anderen Wert zu verlieren. */
  const update = (next: { readonly onlyAwaiting?: boolean; readonly search?: string }) => {
    const params = new URLSearchParams();
    if (next.onlyAwaiting ?? onlyAwaiting) params.set('filter', 'offen');
    const q = next.search ?? search;
    if (q !== '') params.set('q', q);
    setSearchParams(params, { replace: true, preventScrollReset: true });
  };

  /** Leert die Suche; der Fokus bleibt im Feld, damit man gleich neu tippen kann. */
  const clearSearch = () => {
    update({ search: '' });
    searchRef.current?.focus();
  };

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

  const visible: VisibleFest[] = fests.flatMap((item) => {
    if (onlyAwaiting && item.fest.status !== 'awaiting_back_payment') return [];
    const match = matchFestSearch(item.fest, item.year, search);
    return match ? [{ ...item, hint: match.hint }] : [];
  });

  const emptyMessage = searching
    ? t(onlyAwaiting ? 'fests.noMatchAwaiting' : 'fests.noMatch', { query: search.trim() })
    : t('fests.noneAwaiting');

  return (
    <section className={styles['root']}>
      <div className={styles['searchBox']}>
        <input
          ref={searchRef}
          type="search"
          className={styles['search']}
          aria-label={t('fests.search')}
          placeholder={t('fests.search')}
          value={search}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(event) => {
            update({ search: event.target.value });
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && search !== '') {
              event.preventDefault();
              clearSearch();
            }
          }}
        />
        {search !== '' ? (
          <button
            type="button"
            className={styles['clear']}
            aria-label={t('fests.clearSearch')}
            onClick={clearSearch}
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <ChipGroup legend={t('fests.filter')}>
        <Chip
          name="filter"
          checked={!onlyAwaiting}
          onChange={() => {
            update({ onlyAwaiting: false });
          }}
          label={t('fests.filterAll')}
        />
        <Chip
          name="filter"
          checked={onlyAwaiting}
          onChange={() => {
            update({ onlyAwaiting: true });
          }}
          label={t('fests.filterAwaiting')}
        />
      </ChipGroup>

      {visible.length === 0 ? (
        <p className={styles['meta']} role="status">
          {emptyMessage}
        </p>
      ) : null}

      {years.map((summary) => (
        <YearGroup
          key={summary.year}
          summary={summary}
          showSum={!onlyAwaiting && !searching}
          items={visible.filter((item) => item.year === summary.year)}
        />
      ))}
      {newFest}
    </section>
  );
}

/** Fest in der Liste; `hint` nennt Ort oder Veranstalter, wenn die Suche dort passt. */
interface VisibleFest extends FestListItem {
  readonly hint: string | null;
}

interface YearGroupProps {
  readonly summary: YearSummary;
  readonly items: readonly VisibleFest[];
  /** Die Jahressumme gilt für alle Feste, in Filter oder Suche wäre sie irreführend. */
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
        {items.map(({ fest, figures, firstDate, lastDate, hint }) => (
          <li key={fest.id}>
            <Link to={`/feste/${fest.id}`} className={styles['row']}>
              <span className={styles['text']}>
                <span className={styles['name']}>{fest.name}</span>
                <span className={styles['meta']}>
                  {/* Das Jahr steht schon in der Überschrift, hier der Zeitraum. */}
                  {[formatDateRange(firstDate, lastDate), festStatusLabel(fest.status), hint]
                    .filter(Boolean)
                    .join(' · ')}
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
