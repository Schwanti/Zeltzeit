/**
 * Hinweis „Zum Löschen nach links wischen“ (FA-BUC-14), bis die Geste auf diesem Gerät einmal
 * benutzt wurde. Gilt pro Gerät und steht deshalb im localStorage, nicht im Konto.
 */
import { useState } from 'react';
import { t } from '../i18n/index.ts';
import { listStyles } from './List.tsx';
import styles from './SwipeRow.module.css';

export const SWIPE_LEARNED_KEY = 'zeltzeit.swipeHint.learned';

function readLearned(): boolean {
  try {
    return window.localStorage.getItem(SWIPE_LEARNED_KEY) === '1';
  } catch {
    // Ohne Speicher (privater Modus mancher Browser) erscheint der Hinweis jedes Mal.
    return false;
  }
}

/** Merkt sich, ob die Geste bekannt ist; `markLearned` nach dem ersten Aufschieben aufrufen. */
export function useSwipeHint() {
  const [learnedBefore] = useState(readLearned);
  const [learned, setLearned] = useState(learnedBefore);
  const markLearned = () => {
    if (learned) return;
    setLearned(true);
    try {
      window.localStorage.setItem(SWIPE_LEARNED_KEY, '1');
    } catch {
      // Dann gilt es nur bis zum nächsten Öffnen der Seite.
    }
  };
  const hint = learnedBefore ? null : (
    <p
      className={`${String(listStyles['hint'])} ${String(styles['hint'])}`}
      data-learned={learned ? 'true' : undefined}
    >
      {t('swipe.hint')}
    </p>
  );
  return { hint, markLearned };
}
