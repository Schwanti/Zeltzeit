/** Tags einer Schicht (FA-SCH-06): bereinigen und aus alten Rollen übernehmen. */
import { describe, expect, it } from 'vitest';
import { MAX_TAG_LENGTH, MAX_TAGS, legacyShiftTags, normalizeTags, rankTags } from './tags.ts';

describe('[FA-SCH-06] normalizeTags', () => {
  it('bereinigt Leerzeichen und lässt Leeres weg', () => {
    expect(normalizeTags(['  Bedienung ', 'Mittel   schicht', '', '   '])).toEqual([
      'Bedienung',
      'Mittel schicht',
    ]);
  });

  it('entfernt Doppelte ohne Rücksicht auf Groß- und Kleinschreibung, das erste bleibt', () => {
    expect(normalizeTags(['Schänke', 'schänke', 'SCHÄNKE', 'Bedienung'])).toEqual([
      'Schänke',
      'Bedienung',
    ]);
  });

  it('kürzt zu lange Tags und begrenzt die Anzahl', () => {
    const long = 'x'.repeat(MAX_TAG_LENGTH + 5);
    expect(normalizeTags([long])).toEqual(['x'.repeat(MAX_TAG_LENGTH)]);
    const many = Array.from({ length: MAX_TAGS + 3 }, (_, i) => `Tag ${String(i)}`);
    expect(normalizeTags(many)).toHaveLength(MAX_TAGS);
  });

  it('übersteht Werte, die keine Texte sind', () => {
    expect(normalizeTags(['Bedienung', 7, null])).toEqual(['Bedienung']);
  });
});

describe('[FA-SCH-06] legacyShiftTags', () => {
  it('übernimmt Rolle und Schichtart als Tags', () => {
    expect(legacyShiftTags('server', 'Mittelschicht')).toEqual(['Bedienung', 'Mittelschicht']);
    expect(legacyShiftTags('busser', null)).toEqual(['Abräumer']);
    expect(legacyShiftTags('bar', '')).toEqual(['Schänke']);
    expect(legacyShiftTags('other', null)).toEqual(['Sonstiges']);
    expect(legacyShiftTags(null, 'Frühschicht')).toEqual(['Frühschicht']);
    expect(legacyShiftTags(null, null)).toEqual([]);
  });

  it('ignoriert unbekannte Rollen und doppelte Angaben', () => {
    expect(legacyShiftTags('koch', null)).toEqual([]);
    expect(legacyShiftTags('server', 'bedienung')).toEqual(['Bedienung']);
  });
});

describe('[FA-SCH-06] rankTags', () => {
  it('sortiert nach Häufigkeit, bei Gleichstand alphabetisch', () => {
    expect(
      rankTags([['Bedienung'], ['Schänke', 'Bedienung'], ['Abräumer'], ['schänke'], []]),
    ).toEqual(['Bedienung', 'Schänke', 'Abräumer']);
  });
});
