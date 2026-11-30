/**
 * Formular zum Anlegen und Bearbeiten eines Festes (FA-FEST-01, FA-FEST-02).
 * Pflicht sind nur Name und Art; alles andere ist optional (Konzept, Abschnitt 6a).
 */
import {
  formatAmount,
  parseAmount,
  type CreateFestInput,
  type Fest,
  type FestKind,
  type PayModel,
} from '@zeltzeit/core';
import { useState } from 'react';
import { Link } from 'react-router';
import { t } from '../../i18n/index.ts';
import { Button } from '../../ui/Button.tsx';
import { SelectField, TextField } from '../../ui/Field.tsx';
import { amountErrorText } from '../../ui/format.ts';
import styles from './FestForm.module.css';
import { FEST_KIND_OPTIONS, PAY_MODEL_OPTIONS, usesHourlyRate } from './labels.ts';

interface FestFormProps {
  readonly initial?: Fest;
  readonly submitLabel: string;
  readonly onSubmit: (input: CreateFestInput) => Promise<void>;
}

type Errors = Partial<Record<'name' | 'hourlyRate' | 'form', string>>;

/** Betrag ohne Euro-Zeichen für das Eingabefeld, z. B. „15,00“. */
const amountForInput = (amount: Fest['hourlyRate']) =>
  amount === null ? '' : formatAmount(amount).replace(/[\s\u00A0\u202F]*€$/, '');

export function FestForm({ initial, submitLabel, onSubmit }: FestFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [kind, setKind] = useState<FestKind>(initial?.kind ?? 'folk_festival');
  const [payModel, setPayModel] = useState<PayModel>(initial?.payModel ?? 'commission');
  const [hourlyRate, setHourlyRate] = useState(amountForInput(initial?.hourlyRate ?? null));
  const [location, setLocation] = useState(initial?.location ?? '');
  const [organizer, setOrganizer] = useState(initial?.organizer ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const showRate = usesHourlyRate(payModel);

  async function handleSubmit(event: { preventDefault: () => void }) {
    event.preventDefault();
    const nextErrors: Errors = {};
    if (name.trim() === '') nextErrors.name = t('festForm.nameRequired');

    let rate: CreateFestInput['hourlyRate'] = null;
    if (showRate && hourlyRate.trim() !== '') {
      const parsed = parseAmount(hourlyRate);
      if (parsed.ok) rate = parsed.value;
      else nextErrors.hourlyRate = amountErrorText(parsed.error);
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      await onSubmit({ name, kind, payModel, hourlyRate: rate, location, organizer, note });
    } catch {
      setErrors({ form: t('festForm.saveError') });
      setSaving(false);
    }
  }

  return (
    <form className={styles['form']} noValidate onSubmit={(event) => void handleSubmit(event)}>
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
        options={PAY_MODEL_OPTIONS}
        onChange={setPayModel}
      />
      {showRate ? (
        <TextField
          label={t('festForm.hourlyRate')}
          value={hourlyRate}
          onChange={setHourlyRate}
          error={errors.hourlyRate}
          inputMode="decimal"
          optional
        />
      ) : null}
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
    </form>
  );
}
