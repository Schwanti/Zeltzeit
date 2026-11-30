/**
 * Fest-Detail (Konzept, Abschnitt 6a): Kennzahlen, Tage mit allen Buchungen, Fest-Posten
 * und Aktionen je Status (FA-AUS-01, FA-FEST-03 bis -08, FA-ABR-02, FA-ABR-04).
 * Jede Buchung führt zum Bearbeiten (FA-BUC-07).
 */
import {
  NotFoundError,
  ZERO_CENT,
  directionOf,
  subtractCents,
  type Category,
  type Cent,
  type Certainty,
  type DayFigures,
  type FestDetails,
  type Id,
} from '@zeltzeit/core';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useToast } from '../../app/Toast.tsx';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useUseCases } from '../../app/UseCasesContext.tsx';
import { plural, t } from '../../i18n/index.ts';
import { Button } from '../../ui/Button.tsx';
import { ConfirmDialog } from '../../ui/ConfirmDialog.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { formatDay, formatMoney } from '../../ui/format.ts';
import { LoadState } from '../../ui/LoadState.tsx';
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
  const query = useLiveQuery((uc) => uc.getFestDetails(festId), festId);

  if (query.status === 'error' && query.error instanceof NotFoundError) {
    return <EmptyState title={t('festForm.notFound')} />;
  }
  if (query.status !== 'ready') return <LoadState query={query} />;
  return <FestDetail details={query.data} />;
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
  readonly note?: string | undefined;
}

function EntryRow({ to, category, amount, certainty, note }: EntryRowProps) {
  const hypothetical = certainty === 'hypothetical';
  const info = directionOf(category) === 'info';
  return (
    <li>
      <Link to={to} className={styles['entry']}>
        <span className={styles['entryText']}>
          <span>{categoryLabel(category)}</span>
          {note ? <span className={styles['muted']}>{note}</span> : null}
          {hypothetical ? (
            <span className={styles['muted']}>{t('festDetail.hypothetical')}</span>
          ) : null}
        </span>
        <span
          className={styles['entryAmount']}
          data-hypothetical={hypothetical ? 'true' : undefined}
          data-info={info ? 'true' : undefined}
        >
          {signedAmount(category, amount, certainty)}
        </span>
      </Link>
    </li>
  );
}

type Dialog = 'end' | 'delete' | null;

function FestDetail({ details }: { readonly details: FestDetails }) {
  const useCases = useUseCases();
  const navigate = useNavigate();
  const showToast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const { fest, figures, days, festEntries } = details;
  const base = `/feste/${fest.id}`;
  const hasBackPayment = festEntries.some((entry) => entry.category === 'back_payment');
  const entryCount = new Set([
    ...days.flatMap((day) => day.entries.map((entry) => entry.entryId)),
    ...festEntries.map((entry) => entry.id),
  ]).size;

  const end = async (expectsBackPayment: boolean) => {
    setDialog(null);
    await useCases.changeFestStatus(fest.id, { type: 'end', expectsBackPayment });
    showToast({ text: t(expectsBackPayment ? 'toast.awaiting' : 'toast.festClosed') });
  };

  return (
    <>
      <section className={styles['head']}>
        <h2 className={styles['name']}>{fest.name}</h2>
        <p className={styles['muted']}>
          {t('festDetail.meta', {
            status: festStatusLabel(fest.status),
            kind: festKindLabel(fest.kind),
          })}
        </p>
        <p className={styles['label']}>{t('figures.net')}</p>
        <p className={styles['net']} data-testid="net">
          {formatMoney(figures.net, figures.hasEstimates)}
        </p>
        {figures.hasEstimates ? (
          <p className={styles['muted']}>{t('common.hasEstimates')}</p>
        ) : null}
      </section>

      <dl className={styles['figures']}>
        <div>
          <dt>{t('figures.gross')}</dt>
          <dd>{formatMoney(figures.gross)}</dd>
        </div>
        <div>
          <dt>{t('figures.deductions')}</dt>
          <dd>{formatMoney(subtractCents(ZERO_CENT, figures.deductions))}</dd>
        </div>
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
            <dd>{t('figures.hoursValue', { hours: HOURS.format(figures.workedMinutes / 60) })}</dd>
          </div>
        ) : null}
        {figures.grossPerHour !== null ? (
          <div>
            <dt>{t('figures.grossPerHour')}</dt>
            <dd>{formatMoney(figures.grossPerHour)}</dd>
          </div>
        ) : null}
        {figures.withheldTax > 0 ? (
          <div>
            <dt>{t('figures.withheldTax')}</dt>
            <dd className={styles['info']}>{formatMoney(figures.withheldTax)}</dd>
          </div>
        ) : null}
      </dl>

      <section className={styles['section']} aria-labelledby="fest-days">
        <h3 id="fest-days" className={styles['sectionTitle']}>
          {t('festDetail.days')}
        </h3>
        {days.length === 0 ? <p className={styles['muted']}>{t('festDetail.noDays')}</p> : null}
        {days.map((day) => (
          <div key={day.shiftId} className={styles['day']}>
            <Link
              to={`${base}/tage/${day.shiftId}`}
              className={styles['dayHead']}
              data-cancelled={day.status === 'cancelled' ? 'true' : undefined}
            >
              <span className={styles['entryText']}>
                <span>{formatDay(day.date)}</span>
                {dayMeta(day) ? <span className={styles['dayMeta']}>{dayMeta(day)}</span> : null}
              </span>
              <span>{formatMoney(day.income, day.hasEstimates)}</span>
            </Link>
            <ul className={styles['entries']}>
              {day.entries.map((entry) => (
                <EntryRow
                  key={entry.entryId}
                  to={`${base}/buchungen/${entry.entryId}`}
                  category={entry.category}
                  amount={entry.amount}
                  certainty={entry.certainty}
                  note={
                    [entry.isShared ? t('festDetail.shared') : null, entry.note]
                      .filter(Boolean)
                      .join(' · ') || undefined
                  }
                />
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className={styles['section']} aria-labelledby="fest-posts">
        <h3 id="fest-posts" className={styles['sectionTitle']}>
          {t('festDetail.festEntries')}
        </h3>
        {fest.status === 'awaiting_back_payment' && !hasBackPayment ? (
          <Link to={`${base}/posten`} className={styles['open']}>
            <span>{t('festDetail.backPaymentOpen')}</span>
            <span>{t('festDetail.addBackPayment')}</span>
          </Link>
        ) : null}
        {festEntries.length === 0 ? (
          <p className={styles['muted']}>{t('festDetail.noFestEntries')}</p>
        ) : (
          <ul className={styles['entries']}>
            {festEntries.map((entry) => (
              <EntryRow
                key={entry.id}
                to={`${base}/buchungen/${entry.id}`}
                category={entry.category}
                amount={entry.amount}
                certainty={entry.certainty}
                note={entry.note ?? undefined}
              />
            ))}
          </ul>
        )}
      </section>

      <section className={styles['actions']}>
        <Link to={`${base}/eintragen`} className={styles['primary']}>
          {t('today.addShift')}
        </Link>
        <Link to={`${base}/posten`} className={styles['secondary']}>
          {t('today.addFestEntry')}
        </Link>
        {fest.status === 'running' ? (
          <Button
            fullWidth
            onClick={() => {
              setDialog('end');
            }}
          >
            {t('festDetail.end')}
          </Button>
        ) : null}
        {fest.status === 'awaiting_back_payment' ? (
          <Button
            fullWidth
            onClick={() => {
              void useCases.changeFestStatus(fest.id, { type: 'close' }).then(() => {
                showToast({ text: t('toast.festClosed') });
              });
            }}
          >
            {t('festDetail.close')}
          </Button>
        ) : null}
        {fest.status === 'closed' ? (
          <Button
            fullWidth
            onClick={() => {
              void useCases
                .changeFestStatus(fest.id, { type: 'reopen', to: 'running' })
                .then(() => {
                  showToast({ text: t('toast.festReopened') });
                });
            }}
          >
            {t('festDetail.reopen')}
          </Button>
        ) : null}
        <Link to={`${base}/bearbeiten`} className={styles['secondary']}>
          {t('today.editFest')}
        </Link>
        <button
          type="button"
          className={styles['danger']}
          onClick={() => {
            setDialog('delete');
          }}
        >
          {t('festDetail.delete')}
        </button>
      </section>

      {dialog === 'end' ? (
        <ConfirmDialog
          title={t('festDetail.end')}
          message={t('festDetail.endQuestion', { name: fest.name })}
          actions={[
            {
              label: t('festDetail.endYes'),
              variant: 'primary',
              onSelect: () => void end(true),
            },
            { label: t('festDetail.endNo'), onSelect: () => void end(false) },
          ]}
          onCancel={() => {
            setDialog(null);
          }}
        />
      ) : null}

      {dialog === 'delete' ? (
        <ConfirmDialog
          title={t('festDetail.delete')}
          message={t('festDetail.deleteQuestion', {
            name: fest.name,
            days: plural('count.days', days.length),
            entries: plural('count.entries', entryCount),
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
