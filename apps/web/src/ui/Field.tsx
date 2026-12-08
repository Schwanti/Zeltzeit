/**
 * Formularfelder mit Beschriftung und Fehlermeldung (NFA-BED-05, NFA-BAR-03).
 * Fehler sind über `aria-invalid` und `aria-describedby` mit dem Feld verbunden.
 */
import { useId, type ReactNode } from 'react';
import { t } from '../i18n/index.ts';
import styles from './Field.module.css';

interface FieldShellProps {
  readonly id: string;
  readonly label: string;
  readonly optional: boolean;
  readonly error: string | undefined;
  readonly children: ReactNode;
}

function FieldShell({ id, label, optional, error, children }: FieldShellProps) {
  return (
    <div className={styles['field']}>
      <label htmlFor={id} className={styles['label']}>
        {label}
        {optional ? <span className={styles['optional']}> {t('common.optional')}</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className={styles['error']}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface TextFieldProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly error?: string | undefined;
  readonly optional?: boolean;
  readonly multiline?: boolean;
  readonly maxLength?: number;
  /** `decimal` öffnet am Handy die Zahlentastatur (NFA-BED-03). */
  readonly inputMode?: 'text' | 'decimal';
  /** Art des Feldes; E-Mail und Passwort für die Anmeldung. */
  readonly type?: 'text' | 'email' | 'password';
  /** Hinweis für Passwort-Manager, z. B. `current-password`. */
  readonly autoComplete?: string;
}

export function TextField({
  label,
  value,
  onChange,
  error,
  optional = false,
  multiline = false,
  maxLength,
  inputMode = 'text',
  type = 'text',
  autoComplete = 'off',
}: TextFieldProps) {
  const id = useId();
  const shared = {
    id,
    value,
    maxLength,
    className: styles['input'],
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : undefined,
  };
  return (
    <FieldShell id={id} label={label} optional={optional} error={error}>
      {multiline ? (
        <textarea
          {...shared}
          rows={3}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      ) : (
        <input
          {...shared}
          type={type}
          inputMode={type === 'text' ? inputMode : undefined}
          autoComplete={autoComplete}
          // Adressen und Passwörter sind keine Wörter: keine roten Wellenlinien.
          spellCheck={type === 'text' ? undefined : false}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}
    </FieldShell>
  );
}

interface SelectFieldProps<V extends string> {
  readonly label: string;
  readonly value: V;
  readonly options: readonly { readonly value: V; readonly label: string }[];
  readonly onChange: (value: V) => void;
}

export function SelectField<V extends string>({
  label,
  value,
  options,
  onChange,
}: SelectFieldProps<V>) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} optional={false} error={undefined}>
      <select
        id={id}
        value={value}
        className={styles['input']}
        onChange={(event) => {
          const selected = options.find((option) => option.value === event.target.value);
          if (selected) onChange(selected.value);
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}
