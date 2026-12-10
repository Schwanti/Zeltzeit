import type { DashboardFest } from '@zeltzeit/core';

/** Farbtöne für Feste, die nicht laufen; Werte in tokens.css (`--color-series-1` bis `-10`). */
export const SERIES_HUES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] as const;

export type Series = 'running' | (typeof SERIES_HUES)[number];

/**
 * Farbe je Fest für Balken und Liste „Dein Jahr“ (FA-DSH-13, NFA-DES-03): laufende Feste in
 * Blau, die anderen nach ihrem ersten Tag in festen Farbtönen. Die Farbe hängt am Fest, nicht
 * an der Rangfolge nach Netto. Erst ab dem elften Fest wiederholt sich ein Ton; das ist dann
 * ein Fest, das zeitlich weit vom ersten mit diesem Ton entfernt liegt. Die Zuordnung steht
 * zusätzlich als Text in der Liste (NFA-DES-08).
 */
export function seriesOf(fests: readonly DashboardFest[]): ReadonlyMap<string, Series> {
  const byStart = [...fests].sort((a, b) =>
    (a.firstDate ?? '9999').localeCompare(b.firstDate ?? '9999'),
  );
  const result = new Map<string, Series>();
  let next = 0;
  for (const item of byStart) {
    if (item.fest.status === 'running') {
      result.set(item.fest.id, 'running');
    } else {
      result.set(item.fest.id, SERIES_HUES[next % SERIES_HUES.length] ?? '1');
      next += 1;
    }
  }
  return result;
}
