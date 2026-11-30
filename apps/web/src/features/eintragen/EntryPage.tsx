/**
 * Eintragen (Konzept, Abschnitt 6a; FA-BUC-01 bis -06, FA-ABR-01/02, FA-SCH-03/05).
 *
 * Standardfall nach der Schicht: Betrag tippen, „Speichern“. Datum (aktueller Arbeitstag)
 * und Kategorie (Tagesverdienst) sind vorbelegt.
 */
import {
  MAX_RANGE_DAYS,
  NotFoundError,
  addDays,
  datesBetween,
  defaultDailyCategory,
  isIsoDate,
  parseAmount,
  type Category,
  type EntryDetails,
  type Fest,
  type Id,
  type IsoDate,
} from '@zeltzeit/core';
import { Delete } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useToast } from '../../app/Toast.tsx';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useUseCases } from '../../app/UseCasesContext.tsx';
import { t } from '../../i18n/index.ts';
import { Button } from '../../ui/Button.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { TextField } from '../../ui/Field.tsx';
import { amountErrorText, formatDay } from '../../ui/format.ts';
import { LoadState } from '../../ui/LoadState.tsx';
import { categoryLabel } from '../feste/labels.ts';
import styles from './EntryPage.module.css';
import {
  KEYPAD_LAYOUT,
  applyKey,
  inputFromCents,
  keyFromKeyboard,
  type KeypadKey,
} from './keypad.ts';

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

/** Ergebnis der Datumswahl: Standard (aktueller Arbeitstag), ein Tag, mehrere Tage oder Fehler. */
type ResolvedDates =
  | { readonly kind: 'workday' }
  | { readonly kind: 'single'; readonly date: IsoDate }
  | { readonly kind: 'multi'; readonly dates: IsoDate[] }
  | { readonly kind: 'invalid'; readonly message: string };

export function EntryPage({ level }: { readonly level: EntryLevel }) {
  const festId = (useParams()['festId'] ?? '') as Id;
  const query = useLiveQuery((uc) => uc.getFestDetails(festId), festId);

  if (query.status === 'error' && query.error instanceof NotFoundError) {
    return <EmptyState title={t('festForm.notFound')} />;
  }
  if (query.status !== 'ready') return <LoadState query={query} />;
  return <EntryForm key={query.data.fest.id} fest={query.data.fest} level={level} />;
}

interface EntryFormProps {
  readonly fest: Fest;
  readonly level: EntryLevel;
  /** Bearbeiten statt neu anlegen (FA-BUC-07). */
  readonly edit?: EntryDetails;
}

export function EntryForm({ fest, level, edit }: EntryFormProps) {
  const useCases = useUseCases();
  const navigate = useNavigate();
  const showToast = useToast();
  const original = edit?.entry;
  const categories = categoriesFor(level, fest, original?.category);
  const workday = useCases.currentWorkday();
  const editDates = edit?.dates ?? [];

  const [input, setInput] = useState(original ? inputFromCents(original.amount) : '');
  const [category, setCategory] = useState<Category>(
    original?.category ?? categories[0] ?? 'other_income',
  );
  const [dateChoice, setDateChoice] = useState<DateChoice>(edit ? 'other' : 'today');
  const [otherDate, setOtherDate] = useState<string>(
    editDates.length === 1 ? (editDates[0] ?? '') : '',
  );
  const [rangeFrom, setRangeFrom] = useState('');
  const [rangeTo, setRangeTo] = useState('');
  const [estimated, setEstimated] = useState(original?.certainty === 'estimated');
  const [note, setNote] = useState(original?.note ?? '');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const press = (key: KeypadKey) => {
    setInput((current) => applyKey(current, key));
    setError(undefined);
  };

  // Physische Tastatur (Desktop, Bluetooth): Ziffern, Komma, Löschen.
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select')) return;
    const key = keyFromKeyboard(event.key);
    if (key) {
      event.preventDefault();
      press(key);
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      onKeyDown(event);
    };
    window.addEventListener('keydown', listener);
    return () => {
      window.removeEventListener('keydown', listener);
    };
  }, []);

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

  async function save() {
    const parsed = parseAmount(input);
    if (!parsed.ok) {
      setError(amountErrorText(parsed.error));
      return;
    }
    // Beim Bearbeiten lässt sich nur das Datum einer Tagesbuchung ändern.
    const canChooseDate = level === 'day' && (!edit || editDates.length === 1);
    const dates: ResolvedDates = canChooseDate ? resolveDates() : { kind: 'workday' };
    if (dates.kind === 'invalid') {
      setError(dates.message);
      return;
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
    try {
      if (original) {
        await useCases.updateEntry(original.id, {
          amount: common.amount,
          category,
          certainty: common.certainty,
          note,
          ...(dates.kind === 'single' ? { date: dates.date } : {}),
        });
        showToast({ text: t('toast.saved') });
        await navigate(`/feste/${fest.id}`);
        return;
      }
      if (level === 'fest') await useCases.addFestEntry(common);
      else if (dates.kind === 'multi')
        await useCases.addMultiDayEntry({ ...common, dates: dates.dates });
      else if (dates.kind === 'single') await useCases.addDayEntry({ ...common, date: dates.date });
      else await useCases.addDayEntry(common);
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
      await navigate(`/?fest=${fest.id}`);
    } catch {
      setError(t('entry.saveError'));
      setSaving(false);
    }
  }

  return (
    <form
      className={styles['form']}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <p className={styles['festName']}>{fest.name}</p>

      <output
        className={styles['amount']}
        aria-live="polite"
        aria-label={t('entry.amount')}
        data-empty={input === '' ? 'true' : undefined}
        data-invalid={error ? 'true' : undefined}
      >
        {t('entry.amountValue', { amount: input || '0' })}
      </output>
      {error ? (
        <p role="alert" className={styles['error']}>
          {error}
        </p>
      ) : null}

      {edit && level === 'day' && editDates.length === 1 ? (
        <label className={styles['rangeField']}>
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

      {level === 'day' && !edit ? (
        <fieldset className={styles['chips']}>
          <legend className="visually-hidden">{t('entry.date')}</legend>
          <Chip
            name="date"
            checked={dateChoice === 'today'}
            onChange={() => {
              setDateChoice('today');
            }}
            label={t('entry.today', { date: formatDay(workday) })}
          />
          <Chip
            name="date"
            checked={dateChoice === 'yesterday'}
            onChange={() => {
              setDateChoice('yesterday');
            }}
            label={t('entry.yesterday', { date: formatDay(addDays(workday, -1)) })}
          />
          <Chip
            name="date"
            checked={dateChoice === 'other'}
            onChange={() => {
              setDateChoice('other');
            }}
            label={t('entry.otherDate')}
          />
          <Chip
            name="date"
            checked={dateChoice === 'range'}
            onChange={() => {
              setDateChoice('range');
            }}
            label={t('entry.multiDay')}
          />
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
          ) : null}
          {dateChoice === 'range' ? (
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
              <p className={styles['hint']}>{t('entry.multiDayHint')}</p>
            </div>
          ) : null}
        </fieldset>
      ) : null}

      <fieldset className={styles['chips']}>
        <legend className="visually-hidden">{t('entry.category')}</legend>
        {categories.map((option) => (
          <Chip
            key={option}
            name="category"
            checked={category === option}
            onChange={() => {
              setCategory(option);
            }}
            label={categoryLabel(option)}
          />
        ))}
      </fieldset>
      {category === 'tax_withheld' ? <p className={styles['hint']}>{t('entry.taxInfo')}</p> : null}

      <label className={styles['switch']}>
        <span>{t('entry.estimated')}</span>
        <input
          type="checkbox"
          role="switch"
          checked={estimated}
          onChange={(event) => {
            setEstimated(event.target.checked);
          }}
        />
      </label>

      <div className={styles['keypad']} role="group" aria-label={t('entry.keypad')}>
        {KEYPAD_LAYOUT.map((key) => (
          <button
            key={key}
            type="button"
            className={styles['key']}
            aria-label={
              key === 'delete'
                ? t('entry.key.delete')
                : key === ','
                  ? t('entry.key.comma')
                  : undefined
            }
            onClick={() => {
              press(key);
            }}
          >
            {key === 'delete' ? <Delete size={24} strokeWidth={1.75} aria-hidden="true" /> : key}
          </button>
        ))}
      </div>

      <Button type="submit" variant="primary" fullWidth disabled={saving}>
        {t('entry.save')}
      </Button>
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
              await navigate(`/feste/${fest.id}`);
            })();
          }}
        >
          {t('entry.delete')}
        </Button>
      ) : null}

      <details className={styles['note']} open={original?.note ? true : undefined}>
        <summary>{t('entry.addNote')}</summary>
        <TextField
          label={t('entry.note')}
          value={note}
          onChange={setNote}
          maxLength={1000}
          multiline
          optional
        />
      </details>
    </form>
  );
}

interface ChipProps {
  readonly name: string;
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: () => void;
}

/** Auswahl-Chip als echtes Radio-Element (Tastatur und Screenreader, NFA-BAR-03). */
function Chip({ name, label, checked, onChange }: ChipProps) {
  return (
    <label className={styles['chip']}>
      <input
        type="radio"
        name={name}
        className="visually-hidden"
        checked={checked}
        onChange={onChange}
      />
      {label}
    </label>
  );
}
