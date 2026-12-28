/**
 * Eintragen (Konzept, Abschnitt 6a; FA-BUC-01 bis -06, FA-ABR-01/02, FA-SCH-03/05).
 *
 * Standardfall nach der Schicht: Betrag tippen, „Speichern“. Datum (aktueller Arbeitstag)
 * und Kategorie (Tagesverdienst) sind vorbelegt. Stunden × Stundenlohn gibt es nur bei
 * Festen mit Stundenlohn (FA-BUC-10); Beginn und Ende der Schicht lassen sich unter
 * „Mehr Angaben“ mit eintragen (FA-BUC-13).
 */
import {
  MAX_INPUT_AMOUNT,
  MAX_RANGE_DAYS,
  NotFoundError,
  ZERO_CENT,
  addDays,
  datesBetween,
  defaultDailyCategory,
  directionOf,
  divideCents,
  formatHours,
  hourlyAmount,
  isIsoDate,
  isLocalTime,
  parseAmount,
  parseHours,
  subtractCents,
  sumCents,
  usesHourlyRate,
  type Category,
  type Cent,
  type DayFigures,
  type DayShare,
  type EntryDetails,
  type Fest,
  type Id,
  type IsoDate,
  type ShiftTimes,
  type EntryHint,
} from '@zeltzeit/core';
import { Check, Clock, Pencil } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useToast } from '../../app/Toast.tsx';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useUseCases } from '../../app/UseCasesContext.tsx';
import { t } from '../../i18n/index.ts';
import { Button } from '../../ui/Button.tsx';
import { Chip, ChipGroup } from '../../ui/Chip.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { TextField } from '../../ui/Field.tsx';
import { amountErrorText, formatDay, formatMoney, hoursErrorText } from '../../ui/format.ts';
import { Chevron, listStyles } from '../../ui/List.tsx';
import { LoadState } from '../../ui/LoadState.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { useDiscardGuard } from '../../ui/useDiscardGuard.tsx';
import { useFocusFirstError } from '../../ui/useFocusFirstError.ts';
import sheetStyles from '../../ui/Sheet.module.css';
import { categoryLabel } from '../feste/labels.ts';
import type { SavedState } from '../heute/savedState.ts';
import styles from './EntryPage.module.css';
import {
  hourlyForEdit,
  inputFromCents,
  sanitizeAmountInput,
  sanitizeHoursInput,
} from './amountInput.ts';

export type EntryLevel = 'day' | 'fest';

/** Weitere Kategorien für einen Tag; die erste Wahl ist immer der Standard des Festes. */
const DAY_CATEGORIES: readonly Category[] = [
  'tip_received',
  'commission',
  'tip_out',
  'cutlery_fee',
  'penalty',
  'other_income',
  'other_expense',
];

/** Posten auf Fest-Ebene (FA-BUC-03). */
const FEST_CATEGORIES: readonly Category[] = [
  'back_payment',
  'bonus',
  'accommodation',
  'travel',
  'tip_out',
  'tax_withheld',
  'other_income',
  'other_expense',
];

/** Einnahme oder Ausgabe; Info-Posten (Steuer) stehen bei den Einnahmen, zählen aber nie. */
export type EntryDirection = 'income' | 'expense';

export function directionGroup(category: Category): EntryDirection {
  return directionOf(category) === 'expense' ? 'expense' : 'income';
}

function categoriesFor(level: EntryLevel, fest: Fest, current?: Category): Category[] {
  const standard = defaultDailyCategory(fest.payModel);
  const list =
    level === 'fest'
      ? [...FEST_CATEGORIES]
      : [standard, ...DAY_CATEGORIES.filter((category) => category !== standard)];
  // Beim Bearbeiten bleibt eine seltene Kategorie wählbar.
  return current && !list.includes(current) ? [current, ...list] : list;
}

type DateChoice = 'today' | 'yesterday' | 'other' | 'range';
type DayMode = 'today' | 'yesterday' | 'other';
/** Lohn als Gesamtbetrag oder als Stunden × Stundenlohn (FA-BUC-10, Regel 17). */
type AmountMode = 'total' | 'hours';

/** Betrag aus der Eingabe, mit Rechnung bei Stunden × Lohn. */
type ResolvedAmount =
  | {
      readonly ok: true;
      readonly value: Cent;
      readonly hourly?: { readonly seconds: number; readonly rate: Cent };
    }
  | { readonly ok: false; readonly message: string };

/** Ergebnis der Datumswahl: Standard (aktueller Arbeitstag), ein Tag, mehrere Tage oder Fehler. */
type ResolvedDates =
  | { readonly kind: 'workday' }
  | { readonly kind: 'single'; readonly date: IsoDate }
  | { readonly kind: 'multi'; readonly dates: IsoDate[] }
  | { readonly kind: 'invalid'; readonly message: string };

function estimatedInitially(entry: EntryDetails['entry'] | undefined): boolean {
  return entry?.certainty === 'estimated';
}

/** Gespeicherte Uhrzeiten der Tage eines Festes, zum Vorausfüllen (FA-BUC-13). */
export type DayTimes = readonly Pick<DayFigures, 'date' | 'start' | 'end'>[];

/** Uhrzeiten aus den Feldern: unverändert, gesetzt, geleert oder Fehler (wie auf der Tag-Seite). */
type ResolvedTimes =
  | { readonly ok: true; readonly times: ShiftTimes | null | undefined }
  | { readonly ok: false; readonly message: string };

/** Anteil aus dem Eingabefeld; „0“ ist hier erlaubt (ein Tag kann leer ausgehen). */
function parseShare(input: string): { ok: true; value: Cent } | { ok: false; message: string } {
  if (input.trim() === '') return { ok: false, message: t('entry.shareMissing') };
  const parsed = parseAmount(input);
  if (parsed.ok) return parsed;
  if (parsed.error === 'zero') return { ok: true, value: ZERO_CENT };
  return { ok: false, message: amountErrorText(parsed.error) };
}

export function EntryPage({ level }: { readonly level: EntryLevel }) {
  const festId = (useParams()['festId'] ?? '') as Id;
  const query = useLiveQuery((uc) => uc.getFestDetails(festId), festId);

  if (query.status === 'error' && query.error instanceof NotFoundError) {
    return <EmptyState title={t('festForm.notFound')} />;
  }
  if (query.status !== 'ready') return <LoadState query={query} />;
  return (
    <EntryForm
      key={query.data.fest.id}
      fest={query.data.fest}
      level={level}
      days={query.data.days}
    />
  );
}

/** Start als Ausgabe, wenn „− Ausgabe“ gewählt wurde (`?art=ausgabe`). */
function useInitialDirection(): EntryDirection {
  const [params] = useSearchParams();
  return params.get('art') === 'ausgabe' ? 'expense' : 'income';
}

interface EntryFormProps {
  readonly fest: Fest;
  readonly level: EntryLevel;
  /** Bearbeiten statt neu anlegen (FA-BUC-07). */
  readonly edit?: EntryDetails;
  /** Uhrzeiten der vorhandenen Tage, zum Vorausfüllen (FA-BUC-13). */
  readonly days: DayTimes;
}

export function EntryForm({ fest, level, edit, days }: EntryFormProps) {
  const useCases = useUseCases();
  const navigate = useNavigate();
  const showToast = useToast();
  const original = edit?.entry;
  const allCategories = categoriesFor(level, fest, original?.category);
  const initialDirection = useInitialDirection();
  const [direction, setDirection] = useState<EntryDirection>(
    original ? directionGroup(original.category) : initialDirection,
  );
  const categories = allCategories.filter((option) => directionGroup(option) === direction);
  const [pickingCategory, setPickingCategory] = useState(false);
  const workday = useCases.currentWorkday();
  const editDates = edit?.dates ?? [];

  const [input, setInput] = useState(original ? inputFromCents(original.amount) : '');
  // Beim Bearbeiten: gespeicherte Rechnung oder die aus der Notiz einer älteren Buchung.
  const [stored] = useState(() => (original ? hourlyForEdit(original) : null));
  // Stunden × Lohn nur bei Festen mit Stundenlohn (FA-BUC-10) und nur bei einer Einnahme
  // für einen Tag; „Stundenlohn und Trinkgeld“ startet so, „Provision und Lohn“ mit dem
  // Gesamtbetrag. Beim Bearbeiten startet es so, wie die Buchung erfasst wurde.
  // Bei Endbetrag-Festen bleibt es beim Betrag allein.
  const [amountMode, setAmountMode] = useState<AmountMode>(
    stored ? (stored.hourly ? 'hours' : 'total') : fest.payModel === 'hourly' ? 'hours' : 'total',
  );
  const [hoursInput, setHoursInput] = useState(
    stored?.hourly ? formatHours(stored.hourly.seconds) : '',
  );
  const [rateInput, setRateInput] = useState(() => {
    const rate = stored?.hourly?.rate ?? fest.hourlyRate;
    return rate === null ? '' : inputFromCents(rate);
  });
  const hoursAvailable =
    usesHourlyRate(fest.payModel) &&
    level === 'day' &&
    (!edit || edit.dates.length === 1) &&
    direction === 'income';
  const mode: AmountMode = hoursAvailable ? amountMode : 'total';
  const [category, setCategory] = useState<Category>(
    original?.category ?? categories[0] ?? 'other_income',
  );
  const [showMore, setShowMore] = useState(Boolean(stored?.note) || estimatedInitially(original));
  const [dateChoice, setDateChoice] = useState<DateChoice>(edit ? 'other' : 'today');
  const [otherDate, setOtherDate] = useState<string>(
    editDates.length === 1 ? (editDates[0] ?? '') : '',
  );
  const [rangeFrom, setRangeFrom] = useState('');
  const [rangeTo, setRangeTo] = useState('');
  const [estimated, setEstimated] = useState(original?.certainty === 'estimated');
  const [note, setNote] = useState(stored?.note ?? original?.note ?? '');
  // Uhrzeiten: bis zur ersten Eingabe zeigen die Felder, was am gewählten Tag gespeichert ist.
  const [timesInput, setTimesInput] = useState<{ start: string; end: string } | null>(null);
  const [timesError, setTimesError] = useState<string>();
  const [manual, setManual] = useState(original?.distribution?.kind === 'manual');
  const [shareInputs, setShareInputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (edit?.shares ?? []).map((share) => [share.date, inputFromCents(share.amount)]),
    ),
  );
  const [shareError, setShareError] = useState<string>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  // Hinweis bei ungewöhnlichem Betrag (FA-BUC-11): gilt für genau diese Eingabe.
  const [warning, setWarning] = useState<{ key: string; hints: EntryHint[] } | null>(null);

  const amountId = useId();
  const hoursId = useId();
  const rateId = useId();
  const amountRef = useRef<HTMLInputElement>(null);
  const [dirty, setDirty] = useState(false);
  const guard = useDiscardGuard(dirty);
  const { formRef, focusFirstError } = useFocusFirstError();
  const hoursRef = useRef<HTMLInputElement>(null);

  // Beim Eintragen ist der Betrag fast immer das Einzige, was getippt wird:
  // Feld direkt fokussieren, damit die Zahlentastatur des Handys aufgeht (NFA-BED-03).
  useEffect(() => {
    if (original) return;
    (mode === 'hours' ? hoursRef : amountRef).current?.focus();
  }, [original, mode]);

  /** Betrag aus dem Feld oder aus Stunden × Stundenlohn (Regel 17). */
  const resolveAmount = (): ResolvedAmount => {
    if (mode === 'total') {
      const parsed = parseAmount(input);
      return parsed.ok ? parsed : { ok: false, message: amountErrorText(parsed.error) };
    }
    const hours = parseHours(hoursInput);
    if (!hours.ok) return { ok: false, message: hoursErrorText(hours.error) };
    const rate = parseAmount(rateInput);
    if (!rate.ok) {
      return { ok: false, message: `${t('entry.rate')}: ${amountErrorText(rate.error)}` };
    }
    const value = hourlyAmount(rate.value, hours.seconds);
    if (value === ZERO_CENT) return { ok: false, message: amountErrorText('zero') };
    if (value > MAX_INPUT_AMOUNT) return { ok: false, message: amountErrorText('too_large') };
    return { ok: true, value, hourly: { seconds: hours.seconds, rate: rate.value } };
  };

  const resolveDates = (): ResolvedDates => {
    switch (dateChoice) {
      case 'today':
        return { kind: 'workday' }; // Der Core bestimmt den Arbeitstag (FA-SCH-05).
      case 'yesterday':
        return { kind: 'single', date: addDays(workday, -1) };
      case 'other':
        return isIsoDate(otherDate)
          ? { kind: 'single', date: otherDate }
          : { kind: 'invalid', message: t('entry.dateRequired') };
      case 'range': {
        const invalid = {
          kind: 'invalid',
          message: t('entry.rangeInvalid', { max: MAX_RANGE_DAYS }),
        } as const;
        if (!isIsoDate(rangeFrom) || !isIsoDate(rangeTo)) return invalid;
        try {
          const dates = datesBetween(rangeFrom, rangeTo);
          return dates.length === 1
            ? { kind: 'single', date: rangeFrom }
            : { kind: 'multi', dates };
        } catch {
          return invalid;
        }
      }
    }
  };

  // Tage, auf die der Betrag verteilt wird: beim Bearbeiten fest, beim Eintragen aus „Von/Bis“.
  const resolvedNew = level === 'day' && !edit ? resolveDates() : null;
  const multiDates: IsoDate[] = edit
    ? editDates.length > 1
      ? editDates
      : []
    : resolvedNew?.kind === 'multi'
      ? resolvedNew.dates
      : [];

  /** Manuelle Anteile prüfen (FA-BUC-04): jeder Tag ausgefüllt, zusammen genau der Betrag. */
  const collectShares = (amount: Cent): DayShare[] | string => {
    const shares: DayShare[] = [];
    for (const date of multiDates) {
      const share = parseShare(shareInputs[date] ?? '');
      if (!share.ok) return `${formatDay(date)}: ${share.message}`;
      shares.push({ date, amount: share.value });
    }
    const sum = sumCents(shares.map((share) => share.amount));
    return sum === amount
      ? shares
      : t('entry.sharesMismatch', { sum: formatMoney(sum), amount: formatMoney(amount) });
  };

  // Ein Tag, für den Beginn und Ende gelten (FA-BUC-13); bei mehreren Tagen, Fest-Posten
  // und Ausgaben gibt es die Uhrzeiten nicht.
  const timesAvailable =
    level === 'day' &&
    direction === 'income' &&
    (edit ? editDates.length === 1 : dateChoice !== 'range' || resolvedNew?.kind === 'single');
  const timesDate: IsoDate | null = !timesAvailable
    ? null
    : edit
      ? isIsoDate(otherDate)
        ? otherDate
        : null
      : resolvedNew?.kind === 'workday'
        ? workday
        : resolvedNew?.kind === 'single'
          ? resolvedNew.date
          : null;
  const storedTimes = days.find((day) => day.date === timesDate);
  const shownStart = timesInput?.start ?? storedTimes?.start ?? '';
  const shownEnd = timesInput?.end ?? storedTimes?.end ?? '';

  /** Uhrzeiten nur mitschicken, wenn sie geändert wurden; beide leer heißt löschen. */
  const resolveTimes = (): ResolvedTimes => {
    if (!timesAvailable || timesInput === null) return { ok: true, times: undefined };
    const { start, end } = timesInput;
    if (isLocalTime(start) && isLocalTime(end)) {
      return start === end
        ? { ok: false, message: t('shift.timesEqual') }
        : { ok: true, times: { start, end } };
    }
    if (isLocalTime(start) || isLocalTime(end)) {
      return { ok: false, message: t('shift.timesIncomplete') };
    }
    return { ok: true, times: null };
  };

  const changeTimes = (field: 'start' | 'end', value: string) => {
    setTimesInput({ start: shownStart, end: shownEnd, [field]: value });
    setTimesError(undefined);
  };

  const parsedAmount = resolveAmount();

  // Beim Bearbeiten lässt sich nur das Datum einer Tagesbuchung ändern.
  const canChooseDate = level === 'day' && (!edit || editDates.length === 1);
  /** Datum einer Buchung für genau einen Tag, sonst `null`: nur sie wird geprüft (Regel 22). */
  const checkedDate = (dates: ResolvedDates): IsoDate | null => {
    if (!canChooseDate) return null;
    if (dates.kind === 'workday') return workday;
    return dates.kind === 'single' ? dates.date : null;
  };
  const checkKey = (amount: Cent, date: IsoDate) => `${category}|${String(amount)}|${date}`;
  const currentDate = checkedDate(canChooseDate ? resolveDates() : { kind: 'workday' });
  const shownHints =
    warning && parsedAmount.ok && currentDate
      ? warning.key === checkKey(parsedAmount.value, currentDate)
        ? warning.hints
        : null
      : null;
  const sharesOpen =
    manual && parsedAmount.ok
      ? subtractCents(
          parsedAmount.value,
          sumCents(
            multiDates.map((date) => {
              const share = parseShare(shareInputs[date] ?? '');
              return share.ok ? share.value : ZERO_CENT;
            }),
          ),
        )
      : null;

  async function save() {
    const parsed = resolveAmount();
    if (!parsed.ok) {
      setError(parsed.message);
      focusFirstError();
      return;
    }
    const dates: ResolvedDates = canChooseDate ? resolveDates() : { kind: 'workday' };
    if (dates.kind === 'invalid') {
      setError(dates.message);
      focusFirstError();
      return;
    }
    const times = resolveTimes();
    if (!times.ok) {
      setShowMore(true);
      setTimesError(times.message);
      focusFirstError();
      return;
    }
    let shares: DayShare[] | null = null;
    if (manual && multiDates.length > 1) {
      const collected = collectShares(parsed.value);
      if (typeof collected === 'string') {
        setShareError(collected);
        return;
      }
      shares = collected;
    }
    // Ungewöhnlicher Betrag: einmal nachfragen, „Trotzdem speichern“ speichert (FA-BUC-11).
    const hintDate = checkedDate(dates);
    if (hintDate) {
      const key = checkKey(parsed.value, hintDate);
      if (warning?.key !== key) {
        const hints = await useCases
          .checkEntry({
            festId: fest.id,
            date: hintDate,
            category,
            amount: parsed.value,
            entryId: original?.id ?? null,
          })
          .catch((): EntryHint[] => []); // Ein Hinweis darf das Speichern nie verhindern.
        if (hints.length > 0) {
          setWarning({ key, hints });
          return;
        }
      }
    }
    setSaving(true);
    const common = {
      festId: fest.id,
      category,
      amount: parsed.value,
      certainty: estimated
        ? ('estimated' as const)
        : original?.certainty === 'hypothetical'
          ? ('hypothetical' as const)
          : ('confirmed' as const),
      note,
    };
    // Die Rechnung gehört zur Buchung, aber nur bei genau einem Tag (Regel 17).
    const hourly = dates.kind === 'multi' ? null : (parsed.hourly ?? null);
    try {
      if (original) {
        await useCases.updateEntry(original.id, {
          amount: common.amount,
          category,
          certainty: common.certainty,
          note,
          hourly,
          ...(dates.kind === 'single' ? { date: dates.date } : {}),
          ...(editDates.length > 1 ? { shares } : {}),
          ...(times.times === undefined ? {} : { times: times.times }),
        });
        showToast({ text: t('toast.saved') });
        guard.leave();
        await navigate(`/feste/${fest.id}`);
        return;
      }
      if (level === 'fest') await useCases.addFestEntry(common);
      else if (dates.kind === 'multi')
        await useCases.addMultiDayEntry({
          ...common,
          dates: dates.dates,
          ...(shares ? { shares } : {}),
        });
      else {
        const day = {
          ...common,
          hourly,
          ...(dates.kind === 'single' ? { date: dates.date } : {}),
          ...(times.times === undefined ? {} : { times: times.times }),
        };
        await useCases.addDayEntry(day);
      }
      // Stundenlohn am Fest merken und beim nächsten Mal vorschlagen (FA-BUC-10).
      if (hourly && hourly.rate !== fest.hourlyRate) {
        await useCases.updateFest(fest.id, { hourlyRate: hourly.rate });
      }
      if (category === 'back_payment' && fest.status === 'awaiting_back_payment') {
        // FA-FEST-06: nach der Nachzahlung das Abschließen anbieten.
        showToast({
          text: t('toast.backPaymentSaved'),
          action: {
            label: t('toast.closeFest'),
            onSelect: () => {
              void useCases.changeFestStatus(fest.id, { type: 'close' });
            },
          },
        });
      } else {
        showToast({ text: t('toast.saved') });
      }
      guard.leave();
      const saved: SavedState = { saved: directionOf(category) };
      await navigate(`/?fest=${fest.id}`, { state: saved });
    } catch {
      guard.stay();
      setError(t('entry.saveError'));
      setSaving(false);
    }
  }

  const dayMode: DayMode =
    dateChoice === 'today' ? 'today' : dateChoice === 'yesterday' ? 'yesterday' : 'other';
  const evenShare =
    multiDates.length > 1 && parsedAmount.ok && !manual
      ? divideCents(parsedAmount.value, multiDates.length)
      : null;
  const amountHint =
    multiDates.length > 1
      ? t('entry.multiHint', {
          days: multiDates.length,
          share:
            evenShare === null || !parsedAmount.ok
              ? ''
              : t('entry.multiShare', {
                  amount: formatMoney(
                    evenShare,
                    evenShare * multiDates.length !== parsedAmount.value,
                  ),
                }),
        })
      : direction === 'expense'
        ? t('entry.expenseHint')
        : null;
  const canPickDay = level === 'day' && !edit;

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

      <Segmented
        legend={t('entry.direction')}
        name="direction"
        value={direction}
        options={[
          { value: 'income', label: t('entry.income') },
          { value: 'expense', label: t('entry.expense') },
        ]}
        onChange={(next) => {
          setDirection(next);
          const first = allCategories.find((option) => directionGroup(option) === next);
          if (first) setCategory(first);
        }}
      />

      <div className={styles['amountRow']}>
        {mode === 'hours' ? (
          <>
            {/* Der Betrag bleibt an seinem Platz und wird aus der Rechenzeile ausgerechnet. */}
            <p
              className={styles['amountField']}
              data-testid="computed-amount"
              data-empty={parsedAmount.ok ? undefined : 'true'}
              aria-live="polite"
            >
              {parsedAmount.ok ? formatMoney(parsedAmount.value) : t('entry.computedEmpty')}
            </p>
            <div className={styles['formula']}>
              <div className={styles['factor']}>
                <div className={styles['factorBox']} data-invalid={error ? 'true' : undefined}>
                  <input
                    ref={hoursRef}
                    id={hoursId}
                    className={styles['factorInput']}
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={t('entry.hoursPlaceholder')}
                    value={hoursInput}
                    aria-invalid={error ? true : undefined}
                    onChange={(event) => {
                      setHoursInput(sanitizeHoursInput(event.target.value));
                      setError(undefined);
                    }}
                  />
                  <span className={styles['factorUnit']} aria-hidden="true">
                    {t('entry.hoursUnit')}
                  </span>
                </div>
                <label htmlFor={hoursId} className={styles['factorLabel']}>
                  {t('entry.hours')}
                </label>
              </div>
              <span className={styles['times']} aria-hidden="true">
                {t('entry.times')}
              </span>
              <div className={styles['factor']}>
                <div className={styles['factorBox']} data-invalid={error ? 'true' : undefined}>
                  <input
                    id={rateId}
                    className={styles['factorInput']}
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={t('entry.ratePlaceholder')}
                    value={rateInput}
                    aria-invalid={error ? true : undefined}
                    onChange={(event) => {
                      setRateInput(sanitizeAmountInput(event.target.value));
                      setError(undefined);
                    }}
                  />
                  <span className={styles['factorUnit']} aria-hidden="true">
                    {t('entry.rateUnit')}
                  </span>
                </div>
                <label htmlFor={rateId} className={styles['factorLabel']}>
                  {t('entry.rate')}
                </label>
              </div>
            </div>
          </>
        ) : (
          <>
            <label htmlFor={amountId} className="visually-hidden">
              {t('entry.amount')}
            </label>
            <div className={styles['amountField']} data-invalid={error ? 'true' : undefined}>
              {direction === 'expense' ? (
                <span className={styles['sign']} aria-hidden="true">
                  {t('entry.minusSign')}
                </span>
              ) : null}
              <input
                ref={amountRef}
                id={amountId}
                className={styles['amountInput']}
                type="text"
                inputMode="decimal"
                enterKeyHint="done"
                autoComplete="off"
                placeholder={t('entry.amountPlaceholder')}
                value={input}
                size={Math.max(1, input.length)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${amountId}-error` : undefined}
                onChange={(event) => {
                  setInput(sanitizeAmountInput(event.target.value));
                  setError(undefined);
                }}
              />
              <span className={styles['currency']} aria-hidden="true">
                {t('entry.currency')}
              </span>
            </div>
          </>
        )}
        {amountHint ? <p className={styles['amountHint']}>{amountHint}</p> : null}
        {error ? (
          <p id={`${amountId}-error`} role="alert" className={styles['error']}>
            {error}
          </p>
        ) : null}
        {hoursAvailable ? (
          <button
            type="button"
            className={styles['modeLink']}
            onClick={() => {
              const next = amountMode === 'hours' ? 'total' : 'hours';
              setAmountMode(next);
              setError(undefined);
              // Stunden × Lohn ist Lohn; der Tagesverdienst wäre hier die falsche Kategorie.
              if (next === 'hours' && category === defaultDailyCategory('commission')) {
                setCategory('wage');
              }
            }}
          >
            {amountMode === 'hours' ? (
              <Pencil size={16} strokeWidth={2} aria-hidden="true" />
            ) : (
              <Clock size={16} strokeWidth={2} aria-hidden="true" />
            )}
            {t(amountMode === 'hours' ? 'entry.useTotal' : 'entry.useHours')}
          </button>
        ) : null}
      </div>

      {canPickDay ? (
        <Segmented
          legend={t('entry.date')}
          name="day"
          value={dayMode}
          options={[
            {
              value: 'today',
              label: t('entry.todayShort'),
              sub: formatDay(workday),
              ariaLabel: t('entry.today', { date: formatDay(workday) }),
            },
            {
              value: 'yesterday',
              label: t('entry.yesterdayShort'),
              sub: formatDay(addDays(workday, -1)),
              ariaLabel: t('entry.yesterday', { date: formatDay(addDays(workday, -1)) }),
            },
            {
              value: 'other',
              label: t('entry.otherShort'),
              sub: t('entry.otherSub'),
              ariaLabel: t('entry.otherDays'),
            },
          ]}
          onChange={(next) => {
            setDateChoice(next === 'other' ? 'other' : next);
            setError(undefined);
          }}
        />
      ) : null}

      {canPickDay && dayMode === 'other' ? (
        <div className={styles['panel']}>
          <ChipGroup legend={t('entry.otherKind')}>
            <Chip
              name="date-kind"
              checked={dateChoice === 'other'}
              onChange={() => {
                setDateChoice('other');
              }}
              label={t('entry.otherDate')}
            />
            <Chip
              name="date-kind"
              checked={dateChoice === 'range'}
              onChange={() => {
                setDateChoice('range');
              }}
              label={t('entry.multiDay')}
            />
          </ChipGroup>
          {dateChoice === 'other' ? (
            <input
              type="date"
              aria-label={t('entry.otherDate')}
              className={styles['dateInput']}
              value={otherDate}
              max={workday}
              onChange={(event) => {
                setOtherDate(event.target.value);
                setError(undefined);
              }}
            />
          ) : (
            <div className={styles['range']}>
              <label className={styles['rangeField']}>
                <span>{t('entry.from')}</span>
                <input
                  type="date"
                  className={styles['dateInput']}
                  value={rangeFrom}
                  max={workday}
                  onChange={(event) => {
                    setRangeFrom(event.target.value);
                    setError(undefined);
                  }}
                />
              </label>
              <label className={styles['rangeField']}>
                <span>{t('entry.to')}</span>
                <input
                  type="date"
                  className={styles['dateInput']}
                  value={rangeTo}
                  max={workday}
                  onChange={(event) => {
                    setRangeTo(event.target.value);
                    setError(undefined);
                  }}
                />
              </label>
            </div>
          )}
        </div>
      ) : null}

      {edit && level === 'day' && editDates.length === 1 ? (
        <label className={`${String(styles['panel'])} ${String(styles['rangeField'])}`}>
          <span>{t('entry.date')}</span>
          <input
            type="date"
            className={styles['dateInput']}
            value={otherDate}
            max={workday}
            onChange={(event) => {
              setOtherDate(event.target.value);
              setError(undefined);
            }}
          />
        </label>
      ) : null}
      {edit && editDates.length > 1 ? (
        <p className={styles['hint']}>
          {t('entry.daysFixed', { dates: editDates.map(formatDay).join(', ') })}
        </p>
      ) : null}

      {multiDates.length > 1 ? (
        <div className={styles['panel']}>
          <label className={styles['switch']}>
            <span>{t('entry.manualShares')}</span>
            <input
              type="checkbox"
              role="switch"
              checked={manual}
              onChange={(event) => {
                setManual(event.target.checked);
                setShareError(undefined);
              }}
            />
          </label>
          {manual ? (
            <>
              <ul className={styles['shareList']}>
                {multiDates.map((date) => (
                  <li key={date} className={styles['shareRow']}>
                    <span aria-hidden="true">{formatDay(date)}</span>
                    <input
                      className={styles['shareInput']}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      aria-label={t('entry.shareFor', { date: formatDay(date) })}
                      value={shareInputs[date] ?? ''}
                      onChange={(event) => {
                        setShareInputs((current) => ({
                          ...current,
                          [date]: sanitizeAmountInput(event.target.value),
                        }));
                        setShareError(undefined);
                      }}
                    />
                  </li>
                ))}
              </ul>
              {sharesOpen !== null ? (
                <p className={styles['hint']} data-testid="shares-open">
                  {sharesOpen === 0
                    ? t('entry.sharesComplete')
                    : sharesOpen > 0
                      ? t('entry.sharesOpen', { amount: formatMoney(sharesOpen) })
                      : t('entry.sharesOver', {
                          amount: formatMoney(subtractCents(ZERO_CENT, sharesOpen)),
                        })}
                </p>
              ) : null}
              {shareError ? (
                <p role="alert" className={styles['error']}>
                  {shareError}
                </p>
              ) : null}
            </>
          ) : (
            <p className={styles['hint']}>{t('entry.multiDayHint')}</p>
          )}
        </div>
      ) : null}

      <div className={listStyles['group']}>
        <button
          type="button"
          className={listStyles['row']}
          aria-haspopup="dialog"
          onClick={() => {
            setPickingCategory(true);
          }}
        >
          <span className={listStyles['rowText']}>{t('entry.category')}</span>
          <span className={listStyles['valueMuted']} data-testid="category-value">
            {categoryLabel(category)}
          </span>
          <Chevron />
        </button>
        <details
          className={styles['more']}
          open={showMore}
          onToggle={(event) => {
            setShowMore(event.currentTarget.open);
          }}
        >
          <summary className={listStyles['row']}>
            <span className={listStyles['rowText']}>{t('entry.more')}</span>
            <span className={listStyles['valueMuted']}>
              {estimated
                ? t('entry.moreEstimated')
                : timesAvailable && shownStart && shownEnd
                  ? t('entry.timesValue', { start: shownStart, end: shownEnd })
                  : t(timesAvailable ? 'entry.moreSummaryTimes' : 'entry.moreSummary')}
            </span>
          </summary>
          {timesAvailable ? (
            <fieldset className={styles['timesField']}>
              <legend className={styles['timesLegend']}>{t('shift.times')}</legend>
              <div className={styles['range']}>
                <label className={styles['rangeField']}>
                  <span>{t('shift.start')}</span>
                  <input
                    type="time"
                    className={styles['dateInput']}
                    value={shownStart}
                    aria-invalid={timesError ? true : undefined}
                    onChange={(event) => {
                      changeTimes('start', event.target.value);
                    }}
                  />
                </label>
                <label className={styles['rangeField']}>
                  <span>{t('shift.end')}</span>
                  <input
                    type="time"
                    className={styles['dateInput']}
                    value={shownEnd}
                    aria-invalid={timesError ? true : undefined}
                    onChange={(event) => {
                      changeTimes('end', event.target.value);
                    }}
                  />
                </label>
              </div>
              {timesError ? (
                <p role="alert" className={styles['timesError']}>
                  {timesError}
                </p>
              ) : null}
            </fieldset>
          ) : null}
          <label className={`${String(listStyles['row'])} ${String(styles['switchRow'])}`}>
            <span className={listStyles['rowText']}>{t('entry.estimated')}</span>
            <input
              type="checkbox"
              role="switch"
              className={styles['switchInput']}
              checked={estimated}
              onChange={(event) => {
                setEstimated(event.target.checked);
              }}
            />
          </label>
          <div className={styles['noteField']}>
            <TextField
              label={t('entry.note')}
              value={note}
              onChange={setNote}
              maxLength={1000}
              multiline
              optional
            />
          </div>
        </details>
      </div>
      {category === 'tax_withheld' ? <p className={styles['hint']}>{t('entry.taxInfo')}</p> : null}

      <div role="status" className={styles['warning']} data-testid="entry-warning">
        {shownHints?.map((hint) => (
          <p key={hint.kind}>
            {hint.kind === 'high'
              ? t('entry.hint.high', { average: formatMoney(hint.average) })
              : t('entry.hint.duplicate')}
          </p>
        ))}
      </div>

      <Button type="submit" variant="primary" fullWidth disabled={saving}>
        {shownHints
          ? t('entry.saveAnyway')
          : multiDates.length > 1 && !edit
            ? t('entry.saveDays', { days: multiDates.length })
            : t('entry.save')}
      </Button>

      {original?.shiftIds.length === 1 ? (
        // Uhrzeiten, Rolle und „ausgefallen“ gehören zum Tag, nicht zur Buchung (FA-SCH-08).
        <ul className={listStyles['group']}>
          <li>
            <Link
              to={`/feste/${fest.id}/tage/${original.shiftIds[0] ?? ''}`}
              className={listStyles['row']}
            >
              <span className={listStyles['rowText']}>
                <span>{t('shift.title')}</span>
                <span className={listStyles['sub']}>{t('entry.editDayHint')}</span>
              </span>
              <Chevron />
            </Link>
          </li>
        </ul>
      ) : null}

      {original ? (
        <Button
          fullWidth
          disabled={saving}
          onClick={() => {
            void (async () => {
              setSaving(true);
              await useCases.deleteEntry(original.id);
              showToast({
                text: t('toast.entryDeleted'),
                action: {
                  label: t('toast.undo'),
                  onSelect: () => {
                    void useCases.restoreEntry(original.id);
                  },
                },
              });
              guard.leave();
              await navigate(`/feste/${fest.id}`);
            })();
          }}
        >
          {t('entry.delete')}
        </Button>
      ) : null}

      {pickingCategory ? (
        <Sheet
          title={t('entry.categoryTitle', {
            direction: t(direction === 'expense' ? 'entry.expense' : 'entry.income'),
          })}
          onClose={() => {
            setPickingCategory(false);
          }}
        >
          {(close) => (
            <fieldset className={sheetStyles['options']}>
              <legend className="visually-hidden">{t('entry.category')}</legend>
              {categories.map((option) => (
                <label key={option} className={sheetStyles['option']}>
                  <input
                    type="radio"
                    name="category"
                    className="visually-hidden"
                    checked={category === option}
                    onChange={() => {
                      setCategory(option);
                      close();
                    }}
                  />
                  <span className={sheetStyles['optionText']}>
                    <span>{categoryLabel(option)}</span>
                    {directionOf(option) === 'info' ? (
                      <span className={sheetStyles['optionSub']}>{t('entry.infoOnly')}</span>
                    ) : null}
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
          )}
        </Sheet>
      ) : null}
      {guard.dialog}
    </form>
  );
}
