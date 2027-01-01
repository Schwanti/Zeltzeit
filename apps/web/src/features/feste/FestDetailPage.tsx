/**
 * Fest-Detail (Konzept, Abschnitt 6a): Kennzahlen, Tage mit allen Buchungen, Fest-Posten
 * und Aktionen je Status (FA-AUS-01, FA-FEST-03 bis -08, FA-ABR-02, FA-ABR-04).
 * Jede Buchung führt zum Bearbeiten (FA-BUC-07); nach links gewischt lässt sie sich gleich
 * hier löschen (FA-BUC-14).
 */
import {
  NotFoundError,
  ZERO_CENT,
  defaultDailyCategory,
  directionOf,
  subtractCents,
  type Category,
  type Cent,
  type Certainty,
  type DayFigures,
  type FestDetails,
  type Id,
} from '@zeltzeit/core';
import { useRef, useState, type ComponentProps } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useToast } from '../../app/Toast.tsx';
import { useDeleteEntry } from '../../app/useDeleteEntry.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useUseCases } from '../../app/UseCasesContext.tsx';
import { plural, t } from '../../i18n/index.ts';
import { Plus } from 'lucide-react';
import { ConfirmDialog } from '../../ui/ConfirmDialog.tsx';
import { EndFestDialog } from './EndFestDialog.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { formatDateRange, formatDay, formatHourly, formatMoney } from '../../ui/format.ts';
import { Chevron, EntryActionBar, Section, listStyles } from '../../ui/List.tsx';
import { LoadState } from '../../ui/LoadState.tsx';
import { useSwipeHint } from '../../ui/SwipeHint.tsx';
import { SwipeRow } from '../../ui/SwipeRow.tsx';
import styles from './FestDetailPage.module.css';
import { categoryLabel, festKindLabel, festStatusLabel, shiftRoleLabel } from './labels.ts';

const HOURS = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });

/** Uhrzeiten, Rolle, Schichtart und „ausgefallen“ eines Tages in einer Zeile. */
function dayMeta(day: DayFigures): string {
  return [
    day.start !== null && day.end !== null ? `${day.start}\u2013${day.end}` : null,
    day.role === null ? null : shiftRoleLabel(day.role),
    day.roleNote,
    day.status === 'cancelled' ? t('shift.cancelled') : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function FestDetailPage() {
  const festId = (useParams()['festId'] ?? '') as Id;
  const query = useLiveQuery((uc) => uc.getFestDetails(festId), festId, {
    cacheAs: `fest:${festId}`,
  });

  if (query.status === 'error' && query.error instanceof NotFoundError) {
    return <EmptyState title={t('festForm.notFound')} />;
  }
  if (query.status !== 'ready') return <LoadState query={query} />;
  return <FestDetail details={query.data} />;
}

/**
 * Die eine Buchung eines Tages, wenn sie keine eigene Zeile braucht: genau eine Einnahme,
 * bestätigt oder geschätzt, ohne Notiz und nicht über mehrere Tage verteilt. Dann zeigt
 * die Tageszeile ihren Betrag und führt direkt zum Bearbeiten.
 */
function soleEntry(day: DayFigures) {
  const [only] = day.entries;
  if (day.entries.length !== 1 || !only) return null;
  if (directionOf(only.category) !== 'income') return null;
  if (only.isShared || only.note !== null || only.certainty === 'hypothetical') return null;
  return only;
}

/** Betrag mit Vorzeichen nach Richtung: Ausgaben mit „−“, Info-Posten ohne (NFA-DES-08). */
function signedAmount(category: Category, amount: Cent, certainty: Certainty): string {
  const value = directionOf(category) === 'expense' ? subtractCents(ZERO_CENT, amount) : amount;
  return formatMoney(value, certainty === 'estimated');
}

interface EntryRowProps {
  readonly to: string;
  readonly category: Category;
  readonly amount: Cent;
  readonly certainty: Certainty;
  /** Herkunft und Notiz in der zweiten Zeile. */
  readonly meta?: string | undefined;
  readonly nested?: boolean;
  readonly swipe: Omit<ComponentProps<typeof SwipeRow>, 'children'>;
}

function EntryRow({ to, category, amount, certainty, meta, nested = false, swipe }: EntryRowProps) {
  const hypothetical = certainty === 'hypothetical';
  const info = directionOf(category) === 'info';
  const sub = [
    meta,
    hypothetical ? t('festDetail.hypothetical') : null,
    info ? t('festDetail.infoOnly') : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <li>
      <SwipeRow {...swipe}>
        <Link
          to={to}
          className={`${String(listStyles['row'])} ${nested ? String(styles['nested']) : ''}`}
        >
          <span className={listStyles['rowText']}>
            <span>{categoryLabel(category)}</span>
            {sub ? <span className={listStyles['sub']}>{sub}</span> : null}
          </span>
          <span
            className={info || hypothetical ? listStyles['valueMuted'] : listStyles['value']}
            data-hypothetical={hypothetical ? 'true' : undefined}
            data-info={info ? 'true' : undefined}
          >
            {signedAmount(category, amount, certainty)}
          </span>
          <Chevron />
        </Link>
      </SwipeRow>
    </li>
  );
}

type Dialog = 'end' | 'delete' | null;

function FestDetail({ details }: { readonly details: FestDetails }) {
  const useCases = useUseCases();
  const navigate = useNavigate();
  const showToast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const deleteEntry = useDeleteEntry();
  const { hint: swipeHint, markLearned } = useSwipeHint();
  /** Sammelbuchung, die nach einer Rückfrage an allen ihren Tagen verschwindet. */
  const [sharedToDelete, setSharedToDelete] = useState<{ id: Id; days: number } | null>(null);
  /** Buchung, deren Zeilen gerade hinausgleiten. */
  const [removing, setRemoving] = useState<Id | null>(null);
  const deletingRef = useRef<Id | null>(null);
  const { fest, figures, days, festEntries } = details;
  const base = `/feste/${fest.id}`;
  const hasBackPayment = festEntries.some((entry) => entry.category === 'back_payment');
  const entryIds = new Set([
    ...days.flatMap((day) => day.entries.map((entry) => entry.entryId)),
    ...festEntries.map((entry) => entry.id),
  ]);
  const dayCount = (entryId: Id) =>
    days.filter((day) => day.entries.some((entry) => entry.entryId === entryId)).length;
  // Gelöscht und aus der Liste verschwunden: „Rückgängig“ soll sie wieder normal zeigen.
  if (removing !== null && !entryIds.has(removing)) setRemoving(null);

  /** Erst gleitet die Zeile hinaus, bei einer Sammelbuchung an jedem Tag, dann wird gelöscht. */
  const remove = async (entryId: Id) => {
    if (deletingRef.current === entryId) return;
    deletingRef.current = entryId;
    const count = dayCount(entryId);
    try {
      await deleteEntry(
        entryId,
        count > 1 ? t('toast.sharedEntryDeleted', { days: count }) : undefined,
      );
    } catch {
      // Die Buchung ist noch da, also auch ihre Zeile.
      setRemoving(null);
    } finally {
      deletingRef.current = null;
    }
  };
  const swipeProps = (entryId: Id) => ({
    onDelete: () => {
      const count = dayCount(entryId);
      if (count > 1) setSharedToDelete({ id: entryId, days: count });
      else setRemoving(entryId);
    },
    removing: removing === entryId,
    onRemoved: () => void remove(entryId),
    onOpened: markLearned,
  });

  const deductions = [
    ...days.flatMap((day) =>
      day.entries
        .filter((entry) => directionOf(entry.category) === 'expense')
        .map((entry) => ({
          key: `${day.shiftId}-${entry.entryId}`,
          entryId: entry.entryId,
          category: entry.category,
          amount: entry.amount,
          certainty: entry.certainty,
          meta: [formatDay(day.date), entry.isShared ? t('festDetail.shared') : null, entry.note]
            .filter(Boolean)
            .join(' · '),
        })),
    ),
    ...festEntries
      .filter((entry) => directionOf(entry.category) === 'expense')
      .map((entry) => ({
        key: entry.id,
        entryId: entry.id,
        category: entry.category,
        amount: entry.amount,
        certainty: entry.certainty,
        meta: [t('festDetail.festEntry'), entry.note].filter(Boolean).join(' · '),
      })),
  ];
  const otherFestEntries = festEntries.filter((entry) => directionOf(entry.category) !== 'expense');
  const range = formatDateRange(days[0]?.date ?? null, days.at(-1)?.date ?? null);

  return (
    <>
      <section className={styles['head']}>
        <h2 className={styles['name']}>{fest.name}</h2>
        <p className={styles['meta']}>
          <span className={styles['pill']} data-status={fest.status} data-testid="fest-status">
            {festStatusLabel(fest.status)}
          </span>
          <span>{range ? `${festKindLabel(fest.kind)} · ${range}` : festKindLabel(fest.kind)}</span>
        </p>
      </section>

      <section className={styles['card']} aria-label={t('festDetail.figures')}>
        <div className={styles['heroBlock']}>
          <p className={styles['label']}>{t('figures.net')}</p>
          <p className={styles['net']} data-testid="net">
            {formatMoney(figures.net, figures.hasEstimates)}
          </p>
          {figures.hasEstimates ? (
            <p className={styles['label']}>{t('common.hasEstimates')}</p>
          ) : null}
        </div>

        <dl className={styles['calc']}>
          <div>
            <dt>{t('figures.gross')}</dt>
            <dd data-testid="gross-detail">{formatMoney(figures.gross)}</dd>
          </div>
          <div>
            <dt>{t('festDetail.minusDeductions')}</dt>
            <dd data-testid="deductions">{formatMoney(figures.deductions)}</dd>
          </div>
          <div className={styles['calcTotal']}>
            <dt>{t('festDetail.equalsNet')}</dt>
            <dd>{formatMoney(figures.net, figures.hasEstimates)}</dd>
          </div>
        </dl>

        <dl className={styles['tiles']}>
          <div>
            <dt>{t('figures.grossPerDay')}</dt>
            <dd>
              {figures.grossPerDay === null ? t('common.none') : formatMoney(figures.grossPerDay)}
            </dd>
          </div>
          <div>
            <dt>{t('figures.workdaysLabel')}</dt>
            <dd>{String(figures.workdays)}</dd>
          </div>
          {figures.workedMinutes !== null ? (
            <div>
              <dt>{t('figures.hours')}</dt>
              <dd>
                {t('figures.hoursValue', { hours: HOURS.format(figures.workedMinutes / 60) })}
              </dd>
            </div>
          ) : null}
          {figures.grossPerHour !== null ? (
            <div>
              <dt>{t('figures.grossPerHour')}</dt>
              <dd>{formatMoney(figures.grossPerHour)}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <Section id="fest-days" title={t('festDetail.days')}>
        {days.length === 0 ? (
          <p className={listStyles['hint']}>{t('festDetail.noDays')}</p>
        ) : (
          <ul className={listStyles['group']}>
            {days.map((day) => {
              const shown = day.entries.filter(
                (entry) => directionOf(entry.category) !== 'expense',
              );
              const expenseCount = day.entries.length - shown.length;
              const meta = [
                dayMeta(day),
                expenseCount > 0 ? plural('festDetail.deductionCount', expenseCount) : null,
              ]
                .filter(Boolean)
                .join(' · ');
              const sole = soleEntry(day);
              if (sole) {
                const soleMeta = [
                  dayMeta(day),
                  sole.category === defaultDailyCategory(fest.payModel)
                    ? null
                    : categoryLabel(sole.category),
                  sole.hourly ? formatHourly(sole.hourly) : null,
                ]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <li key={day.shiftId}>
                    <SwipeRow {...swipeProps(sole.entryId)}>
                      <Link
                        to={`${base}/buchungen/${sole.entryId}`}
                        className={`${String(listStyles['row'])} ${String(styles['dayHead'])}`}
                        data-cancelled={day.status === 'cancelled' ? 'true' : undefined}
                      >
                        <span className={listStyles['rowText']}>
                          <span>{formatDay(day.date)}</span>
                          {soleMeta ? <span className={listStyles['sub']}>{soleMeta}</span> : null}
                        </span>
                        <span className={listStyles['value']}>
                          {formatMoney(sole.amount, sole.certainty === 'estimated')}
                        </span>
                        <Chevron />
                      </Link>
                    </SwipeRow>
                  </li>
                );
              }
              return (
                <li key={day.shiftId}>
                  <Link
                    to={`${base}/tage/${day.shiftId}`}
                    className={`${String(listStyles['row'])} ${String(styles['dayHead'])}`}
                    data-cancelled={day.status === 'cancelled' ? 'true' : undefined}
                  >
                    <span className={listStyles['rowText']}>
                      <span>{formatDay(day.date)}</span>
                      {meta ? <span className={listStyles['sub']}>{meta}</span> : null}
                    </span>
                    <span className={listStyles['value']}>
                      {formatMoney(day.income, day.hasEstimates)}
                    </span>
                    <Chevron />
                  </Link>
                  {shown.length > 0 ? (
                    <ul className={styles['entries']}>
                      {shown.map((entry) => (
                        <EntryRow
                          key={entry.entryId}
                          nested
                          swipe={swipeProps(entry.entryId)}
                          to={`${base}/buchungen/${entry.entryId}`}
                          category={entry.category}
                          amount={entry.amount}
                          certainty={entry.certainty}
                          meta={
                            [
                              entry.isShared ? t('festDetail.shared') : null,
                              entry.hourly ? formatHourly(entry.hourly) : null,
                              entry.note,
                            ]
                              .filter(Boolean)
                              .join(' · ') || undefined
                          }
                        />
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        {days.length > 0 ? swipeHint : null}
      </Section>

      <Section id="fest-deductions" title={t('festDetail.deductions')}>
        {deductions.length === 0 ? (
          <p className={listStyles['hint']}>{t('festDetail.noDeductions')}</p>
        ) : (
          <ul className={listStyles['group']}>
            {deductions.map((item) => (
              <EntryRow
                key={item.key}
                swipe={swipeProps(item.entryId)}
                to={`${base}/buchungen/${item.entryId}`}
                category={item.category}
                amount={item.amount}
                certainty={item.certainty}
                meta={item.meta}
              />
            ))}
            <li className={`${String(listStyles['row'])} ${String(listStyles['total'])}`}>
              <span className={listStyles['rowText']}>{t('festDetail.deductionsTotal')}</span>
              <span className={listStyles['value']} data-testid="deductions-total">
                {formatMoney(subtractCents(ZERO_CENT, figures.deductions))}
              </span>
            </li>
          </ul>
        )}
      </Section>

      <Section id="fest-posts" title={t('festDetail.festEntries')}>
        <ul className={listStyles['group']}>
          {fest.status === 'awaiting_back_payment' && !hasBackPayment ? (
            <li>
              <Link to={`${base}/posten`} className={listStyles['row']}>
                <span className={listStyles['rowText']}>{t('festDetail.backPaymentOpen')}</span>
                <span className={`${String(listStyles['value'])} ${String(listStyles['action'])}`}>
                  {t('festDetail.addBackPayment')}
                </span>
              </Link>
            </li>
          ) : null}
          {otherFestEntries.map((entry) => (
            <EntryRow
              key={entry.id}
              swipe={swipeProps(entry.id)}
              to={`${base}/buchungen/${entry.id}`}
              category={entry.category}
              amount={entry.amount}
              certainty={entry.certainty}
              meta={entry.note ?? undefined}
            />
          ))}
          <li>
            <Link
              to={`${base}/posten`}
              className={`${String(listStyles['row'])} ${String(listStyles['action'])}`}
            >
              <Plus size={18} strokeWidth={2} aria-hidden="true" />
              <span className={listStyles['rowText']}>{t('festDetail.addPost')}</span>
            </Link>
          </li>
        </ul>
        {festEntries.length === 0 ? (
          <p className={listStyles['hint']}>{t('festDetail.noFestEntries')}</p>
        ) : null}
      </Section>

      <Section id="fest-manage" label={t('festDetail.manage')}>
        <div className={listStyles['group']}>
          {fest.status === 'running' ? (
            <button
              type="button"
              className={`${String(listStyles['row'])} ${String(listStyles['action'])}`}
              onClick={() => {
                setDialog('end');
              }}
            >
              {t('festDetail.end')}
            </button>
          ) : null}
          {fest.status === 'awaiting_back_payment' ? (
            <button
              type="button"
              className={`${String(listStyles['row'])} ${String(listStyles['action'])}`}
              onClick={() => {
                void useCases.changeFestStatus(fest.id, { type: 'close' }).then(() => {
                  showToast({ text: t('toast.festClosed') });
                });
              }}
            >
              {t('festDetail.close')}
            </button>
          ) : null}
          {fest.status === 'closed' ? (
            <button
              type="button"
              className={`${String(listStyles['row'])} ${String(listStyles['action'])}`}
              onClick={() => {
                void useCases
                  .changeFestStatus(fest.id, { type: 'reopen', to: 'running' })
                  .then(() => {
                    showToast({ text: t('toast.festReopened') });
                  });
              }}
            >
              {t('festDetail.reopen')}
            </button>
          ) : null}
          <Link
            to={`${base}/bearbeiten`}
            className={`${String(listStyles['row'])} ${String(listStyles['action'])}`}
          >
            {t('festDetail.edit')}
          </Link>
          <Link
            to={`/feste/neu?vorlage=${fest.id}`}
            className={`${String(listStyles['row'])} ${String(listStyles['action'])}`}
          >
            {t('festDetail.copy')}
          </Link>
          <button
            type="button"
            className={`${String(listStyles['row'])} ${String(listStyles['danger'])}`}
            onClick={() => {
              setDialog('delete');
            }}
          >
            {t('festDetail.delete')}
          </button>
        </div>
      </Section>

      <EntryActionBar festId={fest.id} />

      {dialog === 'end' ? (
        <EndFestDialog
          fest={fest}
          onClose={() => {
            setDialog(null);
          }}
        />
      ) : null}

      {sharedToDelete ? (
        <ConfirmDialog
          title={t('festDetail.deleteShared')}
          message={t('festDetail.deleteSharedQuestion', { days: sharedToDelete.days })}
          actions={[
            {
              label: t('festDetail.deleteSharedConfirm'),
              onSelect: () => {
                setSharedToDelete(null);
                setRemoving(sharedToDelete.id);
              },
            },
          ]}
          onCancel={() => {
            setSharedToDelete(null);
          }}
        />
      ) : null}

      {dialog === 'delete' ? (
        <ConfirmDialog
          title={t('festDetail.delete')}
          message={t('festDetail.deleteQuestion', {
            name: fest.name,
            days: plural('count.days', days.length),
            entries: plural('count.entries', entryIds.size),
          })}
          actions={[
            {
              label: t('festDetail.deleteConfirm'),
              onSelect: () => {
                setDialog(null);
                void useCases.deleteFest(fest.id).then(async () => {
                  showToast({ text: t('toast.festDeleted') });
                  await navigate('/feste');
                });
              },
            },
          ]}
          onCancel={() => {
            setDialog(null);
          }}
        />
      ) : null}
    </>
  );
}
