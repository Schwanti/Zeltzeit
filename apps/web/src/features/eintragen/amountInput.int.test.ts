import { describe, expect, it } from 'vitest';
import { inputFromCents, sanitizeAmountInput } from './amountInput.ts';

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
