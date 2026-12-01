import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Timestamp } from './time.ts';
import { isNewerVersion, isSameVersion } from './sync.ts';

const at = (minute: number) =>
  `2026-09-11T20:${String(minute).padStart(2, '0')}:00.000Z` as Timestamp;
const v = (rev: number, minute: number) => ({ rev, updatedAt: at(minute) });

describe('[FA-SYN-04] Abgleichsregel', () => {
  it('höhere Revision gewinnt, auch wenn sie früher geändert wurde', () => {
    expect(isNewerVersion(v(3, 1), v(2, 59))).toBe(true);
    expect(isNewerVersion(v(2, 59), v(3, 1))).toBe(false);
  });

  it('bei gleicher Revision gewinnt die spätere Änderung; gleiche Fassung ist nicht neuer', () => {
    expect(isNewerVersion(v(2, 10), v(2, 9))).toBe(true);
    expect(isNewerVersion(v(2, 9), v(2, 10))).toBe(false);
    expect(isNewerVersion(v(2, 9), v(2, 9))).toBe(false);
    expect(isSameVersion(v(2, 9), v(2, 9))).toBe(true);
    expect(isSameVersion(v(2, 9), v(3, 9))).toBe(false);
  });

  it('ohne vorhandene Fassung ist jede neu', () => {
    expect(isNewerVersion(v(1, 0), undefined)).toBe(true);
  });

  it('ist eine strenge Ordnung: von zwei verschiedenen Fassungen ist genau eine neuer', () => {
    const version = fc.record({
      rev: fc.integer({ min: 1, max: 5 }),
      minute: fc.integer({ min: 0, max: 59 }),
    });
    fc.assert(
      fc.property(version, version, (a, b) => {
        const x = v(a.rev, a.minute);
        const y = v(b.rev, b.minute);
        if (isSameVersion(x, y)) {
          expect(isNewerVersion(x, y) || isNewerVersion(y, x)).toBe(false);
        } else {
          expect(isNewerVersion(x, y)).toBe(!isNewerVersion(y, x));
        }
      }),
    );
  });
});
