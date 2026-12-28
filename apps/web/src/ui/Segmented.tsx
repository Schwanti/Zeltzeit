/** Umschalter aus echten Radio-Elementen (Tastatur und Screenreader, NFA-BAR-03). */
import type { CSSProperties } from 'react';
import styles from './Segmented.module.css';

export interface SegmentedOption<T extends string> {
  readonly value: T;
  readonly label: string;
  /** Zweite, kleine Zeile, z. B. das Datum. */
  readonly sub?: string;
  /** Vorgelesener Name, wenn er von der Anzeige abweicht. */
  readonly ariaLabel?: string;
}

interface SegmentedProps<T extends string> {
  readonly legend: string;
  readonly name: string;
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}

export function Segmented<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
}: SegmentedProps<T>) {
  const selected = options.findIndex((option) => option.value === value);
  const position = { '--count': options.length, '--selected': selected } as CSSProperties;
  return (
    <fieldset
      className={styles['segmented']}
      style={position}
      data-empty={selected < 0 ? 'true' : undefined}
    >
      <legend className="visually-hidden">{legend}</legend>
      {options.map((option) => (
        <label key={option.value} className={styles['option']}>
          <input
            type="radio"
            name={name}
            className="visually-hidden"
            checked={value === option.value}
            aria-label={option.ariaLabel}
            onChange={() => {
              onChange(option.value);
            }}
          />
          <span>{option.label}</span>
          {option.sub ? <span className={styles['sub']}>{option.sub}</span> : null}
        </label>
      ))}
    </fieldset>
  );
}
