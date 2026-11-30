import type { ReactNode } from 'react';
import styles from './EmptyState.module.css';

interface EmptyStateProps {
  readonly title: string;
  readonly hint?: string;
  /** Eine Aktion, z. B. ein Button (FA-APP-05: ein Satz plus eine Aktion). */
  readonly action?: ReactNode;
}

/** Leerer Zustand: ein Satz, optional ein Hinweis und eine Aktion (NFA-DES-06). */
export function EmptyState({ title, hint, action }: EmptyStateProps) {
  return (
    <section className={styles['root']}>
      <p className={styles['title']}>{title}</p>
      {hint ? <p className={styles['hint']}>{hint}</p> : null}
      {action}
    </section>
  );
}
