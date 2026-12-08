/**
 * Tag bearbeiten (FA-SCH-04, -06, -07, -08): Datum, Uhrzeiten, Rolle, Schichtart,
 * „ausgefallen“, Notiz; Tag löschen mit Rückfrage.
 */
import {
  NotFoundError,
  SHIFT_ROLES,
  ValidationError,
  isIsoDate,
  isLocalTime,
  type Id,
  type ShiftDetails,
  type ShiftRole,
} from '@zeltzeit/core';
import { useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useToast } from '../../app/Toast.tsx';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useUseCases } from '../../app/UseCasesContext.tsx';
import { plural, t } from '../../i18n/index.ts';
import { Button } from '../../ui/Button.tsx';
import { Chip, ChipGroup } from '../../ui/Chip.tsx';
import { ConfirmDialog } from '../../ui/ConfirmDialog.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { TextField } from '../../ui/Field.tsx';
import { formatDay } from '../../ui/format.ts';
import { LoadState } from '../../ui/LoadState.tsx';
import { useDiscardGuard } from '../../ui/useDiscardGuard.tsx';
import { useFocusFirstError } from '../../ui/useFocusFirstError.ts';
import styles from './ShiftPage.module.css';
import { shiftRoleLabel } from './labels.ts';

export function ShiftPage() {
  const shiftId = (useParams()['shiftId'] ?? '') as Id;
  const query = useLiveQuery((uc) => uc.getShift(shiftId), shiftId);

  if (query.status === 'error' && query.error instanceof NotFoundError) {
    return <EmptyState title={t('shift.notFound')} />;
  }
  if (query.status !== 'ready') return <LoadState query={query} />;
  return <ShiftForm key={query.data.shift.id} details={query.data} />;
}

function ShiftForm({ details }: { readonly details: ShiftDetails }) {
  const useCases = useUseCases();
  const navigate = useNavigate();
  const showToast = useToast();
  const { shift, fest } = details;
  const festPath = `/feste/${fest.id}`;

  const [date, setDate] = useState<string>(shift.date);
  const [start, setStart] = useState<string>(shift.start ?? '');
  const [end, setEnd] = useState<string>(shift.end ?? '');
  const [role, setRole] = useState<ShiftRole | null>(shift.role);
  const [roleNote, setRoleNote] = useState(shift.roleNote ?? '');
  const [cancelled, setCancelled] = useState(shift.status === 'cancelled');
  const cancelledHintId = useId();
  const [note, setNote] = useState(shift.note ?? '');
  const [dateError, setDateError] = useState<string>();
  const [timeError, setTimeError] = useState<string>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dirty, setDirty] = useState(false);
  const guard = useDiscardGuard(dirty);
  const { formRef, focusFirstError } = useFocusFirstError();

  async function save() {
    setError(undefined);
    if (!isIsoDate(date)) {
      setDateError(t('entry.dateRequired'));
      focusFirstError();
      return;
    }
    const hasStart = isLocalTime(start);
    const hasEnd = isLocalTime(end);
    if (hasStart !== hasEnd) {
      setTimeError(t('shift.timesIncomplete'));
      focusFirstError();
      return;
    }
    if (hasStart && start === end) {
      setTimeError(t('shift.timesEqual'));
      focusFirstError();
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
      guard.leave();
      await navigate(festPath);
    } catch (caught) {
      guard.stay();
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
      ref={formRef}
      className={styles['form']}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      onChange={() => {
        setDirty(true);
      }}
    >
      <p className={styles['festName']}>{fest.name}</p>

      <label className={styles['field']}>
        <span className={styles['label']}>{t('shift.date')}</span>
        <input
          type="date"
          className={styles['input']}
          value={date}
          aria-invalid={dateError ? true : undefined}
          onChange={(event) => {
            setDate(event.target.value);
            setDateError(undefined);
          }}
        />
        {dateError ? (
          <span role="alert" className={styles['error']}>
            {dateError}
          </span>
        ) : null}
      </label>

      <fieldset className={styles['group']}>
        <legend className={styles['label']}>{t('shift.times')}</legend>
        <div className={styles['times']}>
          <label className={styles['field']}>
            <span className={styles['label']}>{t('shift.start')}</span>
            <input
              type="time"
              className={styles['input']}
              value={start}
              aria-invalid={timeError ? true : undefined}
              onChange={(event) => {
                setStart(event.target.value);
                setTimeError(undefined);
              }}
            />
          </label>
          <label className={styles['field']}>
            <span className={styles['label']}>{t('shift.end')}</span>
            <input
              type="time"
              className={styles['input']}
              value={end}
              aria-invalid={timeError ? true : undefined}
              onChange={(event) => {
                setEnd(event.target.value);
                setTimeError(undefined);
              }}
            />
          </label>
        </div>
        {timeError ? (
          <p role="alert" className={styles['error']}>
            {timeError}
          </p>
        ) : (
          <p className={styles['hint']}>{t('shift.timesHint')}</p>
        )}
      </fieldset>

      <div className={styles['group']}>
        <p className={styles['label']} aria-hidden="true">
          {t('shift.role')}
        </p>
        <ChipGroup legend={t('shift.role')}>
          <Chip
            name="role"
            checked={role === null}
            onChange={() => {
              setRole(null);
            }}
            label={t('shift.noRole')}
          />
          {SHIFT_ROLES.map((option) => (
            <Chip
              key={option}
              name="role"
              checked={role === option}
              onChange={() => {
                setRole(option);
              }}
              label={shiftRoleLabel(option)}
            />
          ))}
        </ChipGroup>
      </div>

      <TextField
        label={t('shift.roleNote')}
        value={roleNote}
        onChange={setRoleNote}
        maxLength={50}
        optional
      />

      <div className={styles['group']}>
        <label className={styles['switch']}>
          <span>{t('shift.cancelled')}</span>
          <input
            type="checkbox"
            role="switch"
            aria-describedby={cancelledHintId}
            checked={cancelled}
            onChange={(event) => {
              setCancelled(event.target.checked);
            }}
          />
        </label>
        <p id={cancelledHintId} className={styles['hint']}>
          {t('shift.cancelledHint')}
        </p>
      </div>

      <TextField
        label={t('shift.note')}
        value={note}
        onChange={setNote}
        maxLength={1000}
        multiline
        optional
      />

      {error ? (
        <p role="alert" className={styles['error']}>
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="primary" fullWidth disabled={saving}>
        {t('shift.save')}
      </Button>
      <button
        type="button"
        className={styles['danger']}
        onClick={() => {
          setConfirmDelete(true);
        }}
      >
        {t('shift.delete')}
      </button>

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
                  guard.leave();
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
      {guard.dialog}
    </form>
  );
}
