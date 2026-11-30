import { describe, expect, it } from 'vitest';
import { plural } from './index.ts';

describe('plural', () => {
  it('wählt Einzahl und Mehrzahl', () => {
    expect(plural('figures.workdays', 1)).toBe('1 Arbeitstag');
    expect(plural('figures.workdays', 0)).toBe('0 Arbeitstage');
    expect(plural('figures.workdays', 4)).toBe('4 Arbeitstage');
  });
});
