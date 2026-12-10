import type { DashboardFest } from '@zeltzeit/core';
import { describe, expect, it } from 'vitest';
import { seriesOf } from './festSeries.ts';

/** Ein erfundenes Fest mit erstem Tag und Status; nur die Felder, die die Farbwahl liest. */
function fest(id: string, firstDate: string, status = 'closed'): DashboardFest {
  return { fest: { id, status }, firstDate } as unknown as DashboardFest;
}

describe('[FA-DSH-13] Farben der Feste in „Dein Jahr“', () => {
  it('gibt zehn abgeschlossenen Festen zehn verschiedene Farben, keine davon grau', () => {
    const fests = Array.from({ length: 10 }, (_, i) =>
      fest(`f${String(i)}`, `2026-${String(i + 1).padStart(2, '0')}-01`),
    );
    const series = seriesOf(fests);
    expect(new Set(series.values()).size).toBe(10);
    expect(series.get('f0')).toBe('1');
    expect(series.get('f9')).toBe('10');
  });

  it('färbt das laufende Fest blau und vergibt die Töne nach dem ersten Tag, nicht nach Netto', () => {
    const series = seriesOf([
      fest('spaet', '2026-08-01'),
      fest('laeuft', '2026-12-01', 'running'),
      fest('frueh', '2026-03-01'),
    ]);
    expect(series.get('laeuft')).toBe('running');
    expect(series.get('frueh')).toBe('1');
    expect(series.get('spaet')).toBe('2');
  });

  it('wiederholt erst beim elften abgeschlossenen Fest einen Ton', () => {
    const fests = Array.from({ length: 11 }, (_, i) =>
      fest(`f${String(i)}`, `2026-01-${String(i + 1).padStart(2, '0')}`),
    );
    expect(seriesOf(fests).get('f10')).toBe('1');
  });
});
