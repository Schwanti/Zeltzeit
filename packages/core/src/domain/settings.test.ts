import { describe, expect, it } from 'vitest';
import type { Timestamp } from './time.ts';
import { DEFAULT_SETTINGS, parseSettings } from './settings.ts';

const at = (iso: string) => `${iso}T12:00:00.000Z` as Timestamp;

describe('[FA-APP-03] parseSettings', () => {
  it('ergänzt fehlende Werte mit Standardwerten', () => {
    expect(parseSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('kaputt')).toEqual(DEFAULT_SETTINGS);
  });

  it('übernimmt gültige und verwirft ungültige Werte einzeln', () => {
    expect(
      parseSettings({
        defaultPayModel: 'flat',
        theme: 'neon',
        lastBackupAt: at('2026-09-01'),
        localDataAdoption: 'adopted',
        unbekannt: 1,
      }),
    ).toEqual({
      defaultPayModel: 'flat',
      theme: 'system',
      lastBackupAt: at('2026-09-01'),
      localDataAdoption: 'adopted',
      endSuggestionDismissed: {},
    });
  });

  it('[FA-FEST-07] liest „Läuft noch“ je Fest, Kaputtes fällt auf leer zurück', () => {
    const fest = '01900000-0000-7000-8000-000000000101';
    expect(
      parseSettings({ endSuggestionDismissed: { [fest]: '2026-07-05' } }).endSuggestionDismissed,
    ).toEqual({ [fest]: '2026-07-05' });
    expect(
      parseSettings({ endSuggestionDismissed: { [fest]: 'gestern' } }).endSuggestionDismissed,
    ).toEqual({});
  });
});
