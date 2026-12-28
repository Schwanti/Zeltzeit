/**
 * Bausteine für gruppierte Listen: Abschnitt mit Überschrift, Pfeil am Zeilenende und
 * die Aktionsleiste „Einnahme | Ausgabe“ über der Navigation.
 */
import { ChevronRight, Minus, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { t } from '../i18n/index.ts';
import styles from './List.module.css';

export { styles as listStyles };

interface SectionProps {
  /** Überschrift über der Gruppe; ohne Überschrift braucht es `label`. */
  readonly title?: string;
  readonly label?: string;
  readonly id: string;
  readonly children: ReactNode;
  /** Hinweis unter der Gruppe. */
  readonly hint?: ReactNode;
}

/** Abschnitt mit kleiner Überschrift und weißer Gruppe darunter. */
export function Section({ title, label, id, children, hint }: SectionProps) {
  return (
    <section
      className={styles['section']}
      aria-labelledby={title ? id : undefined}
      aria-label={title ? undefined : label}
    >
      {title ? (
        <h2 id={id} className={styles['title']}>
          {title}
        </h2>
      ) : null}
      {children}
      {hint ? <p className={styles['hint']}>{hint}</p> : null}
    </section>
  );
}

export function Chevron() {
  return (
    <ChevronRight className={styles['chevron']} size={18} strokeWidth={2} aria-hidden="true" />
  );
}

/** Einnahme und Ausgabe eintragen, unten im Daumenbereich (NFA-BED-01, FA-BUC-01). */
export function EntryActionBar({ festId }: { readonly festId: string }) {
  const base = `/feste/${festId}/eintragen`;
  return (
    <>
      <div className={styles['barSpacer']} aria-hidden="true" />
      <div className={styles['actionBar']} data-fixed="true">
        <Link
          to={base}
          className={`${String(styles['barButton'])} ${String(styles['barPrimary'])}`}
        >
          <Plus size={18} strokeWidth={2.2} aria-hidden="true" />
          {t('entry.addIncome')}
        </Link>
        <Link
          to={`${base}?art=ausgabe`}
          className={`${String(styles['barButton'])} ${String(styles['barSecondary'])}`}
        >
          <Minus size={18} strokeWidth={2.2} aria-hidden="true" />
          {t('entry.addExpense')}
        </Link>
      </div>
    </>
  );
}
