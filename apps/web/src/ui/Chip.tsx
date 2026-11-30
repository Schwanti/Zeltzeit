/** Auswahl-Chips als echte Radio-Elemente (Tastatur und Screenreader, NFA-BAR-03). */
import type { ReactNode } from 'react';
import styles from './Chip.module.css';

interface ChipGroupProps {
  /** Unsichtbare Beschriftung der Gruppe für Screenreader. */
  readonly legend: string;
  readonly children: ReactNode;
}

export function ChipGroup({ legend, children }: ChipGroupProps) {
  return (
    <fieldset className={styles['chips']}>
      <legend className="visually-hidden">{legend}</legend>
      {children}
    </fieldset>
  );
}

interface ChipProps {
  readonly name: string;
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: () => void;
}

export function Chip({ name, label, checked, onChange }: ChipProps) {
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
