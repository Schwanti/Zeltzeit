import { describe, expect, it } from 'vitest';
import { cent } from '@zeltzeit/core';
import { hourlyForEdit, inputFromCents, sanitizeAmountInput } from './amountInput.ts';

describe('[FA-BUC-09] Betragsfeld', () => {
  it('lässt nur Ziffern, Komma und Punkt stehen', () => {
    expect(sanitizeAmountInput('480,50')).toBe('480,50');
    expect(sanitizeAmountInput(' 1.234,5 € ')).toBe('1.234,5');
    expect(sanitizeAmountInput('abc')).toBe('');
    expect(sanitizeAmountInput('-12')).toBe('12');
  });

  it('füllt gespeicherte Beträge ohne unnötige Nachkommastellen vor', () => {
    expect(inputFromCents(48_000)).toBe('480');
    expect(inputFromCents(48_050)).toBe('480,50');
    expect(inputFromCents(1)).toBe('0,01');
  });
});

describe('[FA-BUC-10] Stunden × Lohn beim Bearbeiten', () => {
  const hourly = { seconds: 23_400, rate: cent(1200) }; // 6,5 Std. × 12,00 € = 78,00 €

  it('nimmt die gespeicherte Rechnung', () => {
    expect(hourlyForEdit({ amount: cent(7800), hourly, note: 'Abbau' })).toEqual({
      hourly,
      note: 'Abbau',
    });
  });

  it('übernimmt die Rechnung älterer Buchungen aus der Notiz', () => {
    expect(
      hourlyForEdit({ amount: cent(7800), hourly: null, note: '6,5 Std. × 12,00\u00a0€' }),
    ).toEqual({ hourly, note: '' });
    expect(
      hourlyForEdit({ amount: cent(7800), hourly: null, note: '6,5 Std. × 12,00\u00a0€ · Abbau' }),
    ).toEqual({ hourly, note: 'Abbau' });
  });

  it('lässt die Notiz stehen, wenn die Rechnung den Betrag nicht ergibt', () => {
    const note = '6,5 Std. × 12,00\u00a0€';
    expect(hourlyForEdit({ amount: cent(8000), hourly: null, note })).toEqual({
      hourly: null,
      note,
    });
    expect(hourlyForEdit({ amount: cent(8000), hourly: null, note: 'Abbau' })).toEqual({
      hourly: null,
      note: 'Abbau',
    });
    expect(hourlyForEdit({ amount: cent(8000), hourly: null, note: null })).toEqual({
      hourly: null,
      note: '',
    });
  });
});
