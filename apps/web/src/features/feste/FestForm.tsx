/**
 * Formular zum Anlegen und Bearbeiten eines Festes (FA-FEST-01, FA-FEST-02).
 * Pflicht sind nur Name und Art; alles andere ist optional (Konzept, Abschnitt 6a).
 * Ein Stundensatz wird nicht abgefragt: er wird beim ersten Eintragen mit Stunden × Lohn
 * am Fest gemerkt (FA-BUC-10). Die Pauschale steht nur noch zur Wahl, wenn sie schon
 * eingestellt ist.
 */
import type { CreateFestInput, Fest, FestKind, PayModel } from '@zeltzeit/core';
import { useState } from 'react';
import { Link } from 'react-router';
import { t } from '../../i18n/index.ts';
import { Button } from '../../ui/Button.tsx';
import { SelectField, TextField } from '../../ui/Field.tsx';
import { useDiscardGuard } from '../../ui/useDiscardGuard.tsx';
import { useFocusFirstError } from '../../ui/useFocusFirstError.ts';
import styles from './FestForm.module.css';
import { FEST_KIND_OPTIONS, payModelOptions } from './labels.ts';

/** Vorhandenes Fest oder Vorlage für ein neues (FA-FEST-12). */
export type FestFormInitial = Pick<
  Fest,
  'name' | 'kind' | 'payModel' | 'location' | 'organizer'
> & {
  readonly note?: string | null;
};

interface FestFormProps {
  readonly initial?: FestFormInitial;
  /** Vorbelegung der Vergütung bei neuen Festen (FA-APP-03). */
  readonly defaultPayModel?: PayModel;
  readonly submitLabel: string;
  readonly onSubmit: (input: CreateFestInput) => Promise<void>;
}

type Errors = Partial<Record<'name' | 'form', string>>;

export function FestForm({ initial, defaultPayModel, submitLabel, onSubmit }: FestFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [kind, setKind] = useState<FestKind>(initial?.kind ?? 'folk_festival');
  const [payModel, setPayModel] = useState<PayModel>(
    initial?.payModel ?? defaultPayModel ?? 'commission',
  );
  const [location, setLocation] = useState(initial?.location ?? '');
  const [organizer, setOrganizer] = useState(initial?.organizer ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const guard = useDiscardGuard(dirty);
  const { formRef, focusFirstError } = useFocusFirstError();

  async function handleSubmit(event: { preventDefault: () => void }) {
    event.preventDefault();
    const nextErrors: Errors = {};
    if (name.trim() === '') nextErrors.name = t('festForm.nameRequired');

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      focusFirstError();
      return;
    }

    setSaving(true);
    guard.leave();
    try {
      await onSubmit({ name, kind, payModel, location, organizer, note });
    } catch {
      guard.stay();
      setErrors({ form: t('festForm.saveError') });
      setSaving(false);
    }
  }

  return (
    <form
      ref={formRef}
      className={styles['form']}
      noValidate
      onSubmit={(event) => void handleSubmit(event)}
      onChange={() => {
        setDirty(true);
      }}
    >
      <TextField
        label={t('festForm.name')}
        value={name}
        onChange={setName}
        error={errors.name}
        maxLength={100}
      />
      <SelectField
        label={t('festForm.kind')}
        value={kind}
        options={FEST_KIND_OPTIONS}
        onChange={setKind}
      />
      <SelectField
        label={t('festForm.payModel')}
        value={payModel}
        options={payModelOptions(initial?.payModel)}
        onChange={setPayModel}
      />
      <TextField
        label={t('festForm.location')}
        value={location}
        onChange={setLocation}
        maxLength={100}
        optional
      />
      <TextField
        label={t('festForm.organizer')}
        value={organizer}
        onChange={setOrganizer}
        maxLength={100}
        optional
      />
      <TextField
        label={t('festForm.note')}
        value={note}
        onChange={setNote}
        maxLength={1000}
        multiline
        optional
      />

      {errors.form ? (
        <p role="alert" className={styles['formError']}>
          {errors.form}
        </p>
      ) : null}

      <div className={styles['actions']}>
        <Button type="submit" variant="primary" fullWidth disabled={saving}>
          {submitLabel}
        </Button>
        <Link to="/" className={styles['cancel']}>
          {t('common.cancel')}
        </Link>
      </div>
      {guard.dialog}
    </form>
  );
}
