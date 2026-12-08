import { describe, expect, it } from 'vitest';
import { aFest, testId } from '../testing/builders.ts';
import { CATEGORIES, active, defaultDailyCategory, directionOf, usesHourlyRate } from './model.ts';
import type { Timestamp } from './time.ts';

describe('Kategorien', () => {
  it('[NFA-ERW-09] haben stabile Schlüssel mit fester Richtung', () => {
    expect(directionOf('daily_earnings')).toBe('income');
    expect(directionOf('commission')).toBe('income');
    expect(directionOf('back_payment')).toBe('income');
    expect(directionOf('tip_out')).toBe('expense');
    expect(directionOf('tax_withheld')).toBe('info');
    expect(CATEGORIES).toHaveLength(14);
  });

  it('[FA-BUC-01] Standard-Kategorie für den Tagesbetrag folgt dem Vergütungsmodell', () => {
    expect(defaultDailyCategory('commission')).toBe('daily_earnings');
    expect(defaultDailyCategory('hourly')).toBe('wage');
    expect(defaultDailyCategory('flat')).toBe('wage');
    expect(defaultDailyCategory('mixed')).toBe('wage');
  });

  it('[FA-BUC-10] Stunden × Stundenlohn nur bei Stundenlohn und Provision und Lohn', () => {
    expect(usesHourlyRate('hourly')).toBe(true);
    expect(usesHourlyRate('mixed')).toBe(true);
    expect(usesHourlyRate('commission')).toBe(false);
    expect(usesHourlyRate('flat')).toBe(false);
  });
});

describe('[NFA-ERW-04] active', () => {
  it('filtert gelöschte Datensätze heraus', () => {
    const { fest } = aFest().build();
    const deleted = { ...fest, id: testId(), deletedAt: '2026-09-20T10:00:00.000Z' as Timestamp };
    expect(active([deleted, fest])).toEqual([fest]);
  });
});
