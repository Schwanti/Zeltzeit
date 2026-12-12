/** Suche in der Fest-Liste (FA-FEST-13). Alle Daten sind erfunden. */
import { describe, expect, it } from 'vitest';
import { matchFestSearch, type SearchableFest } from './festSearch.ts';

const kellerfest: SearchableFest = {
  name: 'Kellerfest Beispielhausen',
  location: 'Musterstadt an der Straße',
  organizer: 'Brauerei Mösl',
};

describe('[FA-FEST-13] matchFestSearch', () => {
  it('[FA-FEST-13] lässt bei leerer Suche jedes Fest durch, ohne Hinweis', () => {
    expect(matchFestSearch(kellerfest, 2026, '')).toEqual({ hint: null });
    expect(matchFestSearch(kellerfest, 2026, '   ')).toEqual({ hint: null });
  });

  it('[FA-FEST-13] findet Teile des Namens ohne Rücksicht auf Groß- und Kleinschreibung', () => {
    expect(matchFestSearch(kellerfest, 2026, 'KELLER')).toEqual({ hint: null });
    expect(matchFestSearch(kellerfest, 2026, 'fest')).toEqual({ hint: null });
    expect(matchFestSearch(kellerfest, 2026, 'weinfest')).toBeNull();
  });

  it('[FA-FEST-13] verlangt, dass alle Wörter passen', () => {
    expect(matchFestSearch(kellerfest, 2026, 'keller beispiel')).not.toBeNull();
    expect(matchFestSearch(kellerfest, 2026, 'keller weinfest')).toBeNull();
  });

  it('[FA-FEST-13] findet das Jahr, auch zusammen mit dem Namen', () => {
    expect(matchFestSearch(kellerfest, 2026, 'keller 2026')).toEqual({ hint: null });
    expect(matchFestSearch(kellerfest, 2025, 'keller 2026')).toBeNull();
  });

  it('[FA-FEST-13] behandelt Umlaute und ß wie ihre Umschreibung, in beide Richtungen', () => {
    const fest: SearchableFest = { name: 'Weinfest Süßenbach', location: null, organizer: null };
    expect(matchFestSearch(fest, 2026, 'suessenbach')).not.toBeNull();
    expect(matchFestSearch(fest, 2026, 'Süßen')).not.toBeNull();
    const plain: SearchableFest = { name: 'Fest Suessenbach', location: null, organizer: null };
    expect(matchFestSearch(plain, 2026, 'süßenbach')).not.toBeNull();
  });

  it('[FA-FEST-13] findet Ort und Veranstalter und nennt den passenden Ort als Hinweis', () => {
    expect(matchFestSearch(kellerfest, 2026, 'musterstadt')).toEqual({
      hint: 'Musterstadt an der Straße',
    });
    expect(matchFestSearch(kellerfest, 2026, 'strasse')).toEqual({
      hint: 'Musterstadt an der Straße',
    });
    expect(matchFestSearch(kellerfest, 2026, 'moesl')).toEqual({ hint: 'Brauerei Mösl' });
  });

  it('[FA-FEST-13] nennt den Ort, wenn Ort und Veranstalter beide passen', () => {
    const fest: SearchableFest = {
      name: 'Sommerfest',
      location: 'Beispielhausen',
      organizer: 'Verein Beispielhausen',
    };
    expect(matchFestSearch(fest, 2026, 'beispiel')).toEqual({ hint: 'Beispielhausen' });
  });

  it('[FA-FEST-13] verteilt die Wörter auf mehrere Felder', () => {
    expect(matchFestSearch(kellerfest, 2026, 'keller brauerei')).toEqual({
      hint: 'Brauerei Mösl',
    });
  });

  it('[FA-FEST-13] durchsucht die Notiz nicht', () => {
    const fest = { name: 'Sommerfest', location: null, organizer: null, note: 'Musterstadt' };
    expect(matchFestSearch(fest, 2026, 'musterstadt')).toBeNull();
  });
});
