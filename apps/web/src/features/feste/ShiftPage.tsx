/**
 * Tag bearbeiten (FA-SCH-04, -06, -07, -08): oben der Tag mit seinen Buchungen, darunter
 * die Angaben zur Schicht als Gruppe (Datum, Uhrzeiten, Rolle, Schichtart, ausgefallen),
 * Notiz; Tag löschen mit Rückfrage.
 */
import {
  NotFoundError,
  SHIFT_ROLES,
  ValidationError,
  ZERO_CENT,
  directionOf,
  formatHours,
  isIsoDate,
  isLocalTime,
  shiftMinutes,
  subtractCents,
  type DayFigures,
  type Id,
  type ShiftDetails,
  type ShiftRole,
} from '@zeltzeit/core';
import { Check, Minus, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useToast } from '../../app/Toast.tsx';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useUseCases } from '../../app/UseCasesContext.tsx';
import { plural, t } from '../../i18n/index.ts';
import { Button } from '../../ui/Button.tsx';
import { ConfirmDialog } from '../../ui/ConfirmDialog.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { formatDay, formatMoney } from '../../ui/format.ts';
import { Chevron, Section, listStyles } from '../../ui/List.tsx';
import { LoadState } from '../../ui/LoadState.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import sheetStyles from '../../ui/Sheet.module.css';
import styles from './ShiftPage.module.css';
import { categoryLabel, shiftRoleLabel } from './labels.ts';

export function ShiftPage() {
  const shiftId = (useParams()['shiftId'] ?? '') as Id;
  const query = useLiveQuery((uc) => uc.getShift(shiftId), shiftId);

  if (query.status === 'error' && query.error instanceof NotFoundError) {
    return <EmptyState title={t('shift.notFound')} />;
  }
  if (query.status !== 'ready') return <LoadState query={query} />;
  return <ShiftForm key={query.data.shift.id} details={query.data} />;
}

/** Buchungen dieses Tages aus dem Fest-Detail (dieselben Zahlen wie dort). */
function useDayFigures(festId: Id, shiftId: Id): DayFigures | undefined {
  const query = useLiveQuery((uc) => uc.getFestDetails(festId), festId);
  return query.status === 'ready'
    ? query.data.days.find((day) => day.shiftId === shiftId)
    : undefined;
}

function DayEntries({ day, festPath }: { readonly day: DayFigures; readonly festPath: string }) {
  const newEntry = `${festPath}/eintragen?tag=${day.date}`;
  return (
    <Section id="day-entries" title={t('shift.entries')}>
      <ul className={listStyles['group']}>
        {day.entries.map((entry) => {
          const expense = directionOf(entry.category) === 'expense';
          const meta = [
            entry.isShared ? t('festDetail.shared') : null,
            entry.certainty === 'hypothetical' ? t('festDetail.hypothetical') : null,
            entry.note,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <li key={entry.entryId}>
              <Link to={`${festPath}/buchungen/${entry.entryId}`} className={listStyles['row']}>
                <span className={listStyles['rowText']}>
                  <span>{categoryLabel(entry.category)}</span>
                  {meta ? <span className={listStyles['sub']}>{meta}</span> : null}
                </span>
                <span className={listStyles['value']}>
                  {formatMoney(
                    expense ? subtractCents(ZERO_CENT, entry.amount) : entry.amount,
                    entry.certainty === 'estimated',
                  )}
                </span>
                <Chevron />
              </Link>
            </li>
          );
        })}
        <li className={styles['addRow']}>
          <Link
            to={newEntry}
            className={`${String(listStyles['row'])} ${String(listStyles['action'])}`}
          >
            <Plus size={18} strokeWidth={2} aria-hidden="true" />
            {t('shift.addIncome')}
          </Link>
          <Link
            to={`${newEntry}&art=ausgabe`}
            className={`${String(listStyles['row'])} ${String(listStyles['action'])}`}
          >
            <Minus size={18} strokeWidth={2} aria-hidden="true" />
            {t('shift.addExpense')}
          </Link>
        </li>
      </ul>
    </Section>
  );
}

function ShiftForm({ details }: { readonly details: ShiftDetails }) {
  const useCases = useUseCases();
  const navigate = useNavigate();
  const showToast = useToast();
  const { shift, fest } = details;
  const festPath = `/feste/${fest.id}`;
  const day = useDayFigures(fest.id, shift.id);
  const ids = { date: useId(), start: useId(), end: useId(), roleNote: useId(), note: useId() };

  const [date, setDate] = useState<string>(shift.date);
  const [start, setStart] = useState<string>(shift.start ?? '');
  const [end, setEnd] = useState<string>(shift.end ?? '');
  const [role, setRole] = useState<ShiftRole | null>(shift.role);
  const [pickingRole, setPickingRole] = useState(false);
  const [roleNote, setRoleNote] = useState(shift.roleNote ?? '');
  const [cancelled, setCancelled] = useState(shift.status === 'cancelled');
  const [note, setNote] = useState(shift.note ?? '');
  const [dateError, setDateError] = useState<string>();
  const [timeError, setTimeError] = useState<string>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const duration =
    isIsoDate(date) && isLocalTime(start) && isLocalTime(end) && start !== end
      ? formatHours(shiftMinutes(date, start, end) * 60)
      : null;

  async function save() {
    setError(undefined);
    if (!isIsoDate(date)) {
      setDateError(t('entry.dateRequired'));
      return;
    }
    const hasStart = isLocalTime(start);
    const hasEnd = isLocalTime(end);
    if (hasStart !== hasEnd) {
      setTimeError(t('shift.timesIncomplete'));
      return;
    }
    if (hasStart && start === end) {
      setTimeError(t('shift.timesEqual'));
      return;
    }
    setSaving(true);
    try {
      await useCases.updateShift(shift.id, {
        date,
        start: hasStart ? start : null,
        end: hasEnd ? end : null,
        role,
        roleNote,
        status: cancelled ? 'cancelled' : 'worked',
        note,
      });
      showToast({ text: t('toast.saved') });
      await navigate(festPath);
    } catch (caught) {
      setSaving(false);
      if (caught instanceof ValidationError && caught.issues.some((i) => i.path === 'date')) {
        setDateError(t('shift.dateTaken'));
      } else {
        setError(t('entry.saveError'));
      }
    }
  }

  const deleteMessage = [
    t('shift.deleteQuestion', {
      date: formatDay(shift.date),
      entries: plural('count.entries', details.ownEntries),
    }),
    details.sharedEntries > 0 ? plural('shift.deleteShared', details.sharedEntries) : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <form
      className={styles['form']}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <section className={styles['head']} aria-label={t('shift.summary')}>
        <h2 className={styles['day']}>{formatDay(shift.date)}</h2>
        <p className={styles['meta']}>
          {shift.status === 'cancelled' ? (
            <span className={styles['pill']}>{t('shift.cancelled')}</span>
          ) : null}
          <span>{fest.name}</span>
        </p>
        {day ? <p className={styles['incomeLabel']}>{t('shift.income')}</p> : null}
        {day ? (
          <p className={styles['income']} data-testid="day-income">
            {formatMoney(day.income, day.hasEstimates)}
          </p>
        ) : null}
      </section>

      {day ? <DayEntries day={day} festPath={festPath} /> : null}

      <Section
        id="shift-details"
        title={t('shift.details')}
        hint={timeError ? undefined : cancelled ? t('shift.cancelledHint') : t('shift.timesHint')}
      >
        <div className={listStyles['group']}>
          <div className={listStyles['row']}>
            <label htmlFor={ids.date} className={listStyles['rowText']}>
              {t('shift.date')}
            </label>
            <input
              id={ids.date}
              type="date"
              className={styles['inlineInput']}
              value={date}
              aria-invalid={dateError ? true : undefined}
              onChange={(event) => {
                setDate(event.target.value);
                setDateError(undefined);
              }}
            />
          </div>
          <div className={listStyles['row']}>
            <label htmlFor={ids.start} className={listStyles['rowText']}>
              {t('shift.start')}
            </label>
            <input
              id={ids.start}
              type="time"
              className={styles['inlineInput']}
              value={start}
              aria-invalid={timeError ? true : undefined}
              onChange={(event) => {
                setStart(event.target.value);
                setTimeError(undefined);
              }}
            />
          </div>
          <div className={listStyles['row']}>
            <label htmlFor={ids.end} className={listStyles['rowText']}>
              {t('shift.end')}
            </label>
            <input
              id={ids.end}
              type="time"
              className={styles['inlineInput']}
              value={end}
              aria-invalid={timeError ? true : undefined}
              onChange={(event) => {
                setEnd(event.target.value);
                setTimeError(undefined);
              }}
            />
          </div>
          {duration ? (
            <div className={listStyles['row']} data-testid="shift-duration">
              <span className={listStyles['rowText']}>{t('shift.duration')}</span>
              <span className={listStyles['valueMuted']}>
                {t('shift.durationValue', { hours: duration })}
              </span>
            </div>
          ) : null}
          <button
            type="button"
            className={listStyles['row']}
            aria-haspopup="dialog"
            onClick={() => {
              setPickingRole(true);
            }}
          >
            <span className={listStyles['rowText']}>{t('shift.role')}</span>
            <span className={listStyles['valueMuted']} data-testid="role-value">
              {role === null ? t('shift.noRole') : shiftRoleLabel(role)}
            </span>
            <Chevron />
          </button>
          <div className={listStyles['row']}>
            <label htmlFor={ids.roleNote} className={listStyles['rowText']}>
              {t('shift.roleNote')}
            </label>
            <input
              id={ids.roleNote}
              type="text"
              className={styles['inlineText']}
              value={roleNote}
              maxLength={50}
              placeholder={t('shift.optional')}
              autoComplete="off"
              onChange={(event) => {
                setRoleNote(event.target.value);
              }}
            />
          </div>
          <label className={listStyles['row']}>
            <span className={listStyles['rowText']}>{t('shift.cancelled')}</span>
            <input
              type="checkbox"
              role="switch"
              className={styles['switch']}
              checked={cancelled}
              onChange={(event) => {
                setCancelled(event.target.checked);
              }}
            />
          </label>
        </div>
      </Section>
      {dateError ? (
        <p role="alert" className={styles['error']}>
          {dateError}
        </p>
      ) : null}
      {timeError ? (
        <p role="alert" className={styles['error']}>
          {timeError}
        </p>
      ) : null}

      <Section id="shift-note" title={t('shift.note')}>
        <label htmlFor={ids.note} className="visually-hidden">
          {t('shift.note')}
        </label>
        <textarea
          id={ids.note}
          className={styles['note']}
          value={note}
          maxLength={1000}
          rows={3}
          placeholder={t('shift.notePlaceholder')}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
      </Section>

      {error ? (
        <p role="alert" className={styles['error']}>
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="primary" fullWidth disabled={saving}>
        {t('shift.save')}
      </Button>

      <div className={listStyles['group']}>
        <button
          type="button"
          className={`${String(listStyles['row'])} ${String(listStyles['danger'])}`}
          onClick={() => {
            setConfirmDelete(true);
          }}
        >
          {t('shift.delete')}
        </button>
      </div>

      {pickingRole ? (
        <Sheet
          title={t('shift.role')}
          onClose={() => {
            setPickingRole(false);
          }}
        >
          <fieldset className={sheetStyles['options']}>
            <legend className="visually-hidden">{t('shift.role')}</legend>
            {[null, ...SHIFT_ROLES].map((option) => (
              <label key={option ?? 'none'} className={sheetStyles['option']}>
                <input
                  type="radio"
                  name="role"
                  className="visually-hidden"
                  checked={role === option}
                  onChange={() => {
                    setRole(option);
                    setPickingRole(false);
                  }}
                />
                <span className={sheetStyles['optionText']}>
                  {option === null ? t('shift.noRole') : shiftRoleLabel(option)}
                </span>
                <Check
                  className={sheetStyles['check']}
                  size={20}
                  strokeWidth={2.4}
                  aria-hidden="true"
                />
              </label>
            ))}
          </fieldset>
        </Sheet>
      ) : null}

      {confirmDelete ? (
        <ConfirmDialog
          title={t('shift.delete')}
          message={deleteMessage}
          actions={[
            {
              label: t('shift.deleteConfirm'),
              onSelect: () => {
                setConfirmDelete(false);
                void useCases.deleteShift(shift.id).then(async () => {
                  showToast({ text: t('toast.dayDeleted') });
                  await navigate(festPath);
                });
              },
            },
          ]}
          onCancel={() => {
            setConfirmDelete(false);
          }}
        />
      ) : null}
    </form>
  );
}
