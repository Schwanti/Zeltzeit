import { describe, expect, it } from 'vitest';
import { ImportError, firstDateOf, parseImport } from './importFormat.ts';

const file = (fests: unknown[]) => ({ format: 'zeltzeit-import', version: 1, fests });

function errorOf(raw: unknown): ImportError {
  try {
    parseImport(raw);
  } catch (error) {
    return error as ImportError;
  }
  throw new Error('kein Fehler');
}

describe('[FA-DAT-09] Import-Format', () => {
  it('liest ein Fest mit Standardwerten', () => {
    const [fest] = parseImport(
      file([{ name: ' Volksfest Musterstadt ', days: [{ date: '2026-09-11', amount: 333 }] }]),
    );
    expect(fest).toEqual({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
      payModel: 'commission',
      status: 'closed',
      location: null,
      organizer: null,
      note: null,
      days: [
        {
          date: '2026-09-11',
          amount: 33_300,
          category: undefined,
          certainty: 'confirmed',
          note: null,
        },
      ],
      multiDays: [],
      posts: [],
    });
  });

  it('liest alle Felder, Beträge als Zahl oder Text', () => {
    const [fest] = parseImport(
      file([
        {
          name: 'Kellerfest Beispielhausen',
          kind: 'cellar_festival',
          payModel: 'hourly',
          status: 'awaiting_back_payment',
          location: 'Beispielhausen',
          organizer: 'Brauerei Muster',
          note: 'Erfunden',
          days: [
            {
              date: '2026-07-03',
              amount: '1.234,56',
              category: 'wage',
              certainty: 'estimated',
              note: 'Box 3',
            },
          ],
          multiDays: [
            { dates: ['2026-07-04', '2026-07-05'], amount: 888.88, certainty: 'hypothetical' },
          ],
          posts: [{ category: 'tax_withheld', amount: '99' }],
        },
      ]),
    );
    expect(fest?.days[0]).toMatchObject({
      amount: 123_456,
      category: 'wage',
      certainty: 'estimated',
      note: 'Box 3',
    });
    expect(fest?.multiDays[0]).toMatchObject({ amount: 88_888, certainty: 'hypothetical' });
    expect(fest?.posts[0]).toMatchObject({ category: 'tax_withheld', amount: 9_900 });
    expect(fest).toMatchObject({ status: 'awaiting_back_payment', location: 'Beispielhausen' });
  });

  it.each([
    [0, 'positiv'],
    [-5, 'positiv'],
    [12.345, 'Nachkommastellen'],
    [100_000, '99999.99'],
    [Number.NaN, 'Ungültige Eingabe'],
    ['abc', 'invalid_format'],
  ])('lehnt den Betrag %s ab', (amount, message) => {
    const error = errorOf(file([{ name: 'Fest', days: [{ date: '2026-09-11', amount }] }]));
    expect(error).toBeInstanceOf(ImportError);
    expect(error.details[0]).toMatch(/^fests\.0\.days\.0\.amount: /);
    expect(error.details[0]).toContain(message);
  });

  it('nennt Tippfehler in Feldnamen auf Deutsch mit Fundstelle', () => {
    const error = errorOf(file([{ name: 'Fest', days: [{ date: '2026-09-11', amout: 333 }] }]));
    expect(error.details.join(' ')).toMatch(/fests\.0\.days\.0/);
    expect(error.details.join(' ')).toContain('Unbekannter Schlüssel: "amout"');
    expect(error.message).toContain('Import ungültig');
  });

  it.each([
    ['kein Objekt', 'text'],
    ['falsches Format', { format: 'zeltzeit-backup', version: 1, fests: [] }],
    ['neuere Version', { format: 'zeltzeit-import', version: 2, fests: [{ name: 'X' }] }],
    ['keine Feste', file([])],
    ['ungültiges Datum', file([{ name: 'Fest', days: [{ date: '2026-02-30', amount: 1 }] }])],
    [
      'unbekannte Kategorie',
      file([{ name: 'Fest', posts: [{ category: 'Nachzahlung', amount: 1 }] }]),
    ],
    [
      'Sammelbuchung mit einem Tag',
      file([{ name: 'Fest', multiDays: [{ dates: ['2026-09-12'], amount: 1 }] }]),
    ],
    [
      'doppeltes Datum',
      file([{ name: 'Fest', multiDays: [{ dates: ['2026-09-12', '2026-09-12'], amount: 1 }] }]),
    ],
    ['leerer Name', file([{ name: '  ' }])],
  ])('lehnt ab: %s', (_, raw) => {
    expect(errorOf(raw)).toBeInstanceOf(ImportError);
  });

  it('lehnt die Vergütung „Pauschale“ ab, die bei neuen Festen nicht mehr zur Wahl steht', () => {
    const error = errorOf(file([{ name: 'Fest', payModel: 'flat' }]));
    expect(error.details).toHaveLength(1);
    expect(error.details[0]).toMatch(/^fests\.0\.payModel: /);
    expect(error.details[0]).toContain('"hourly"');
    expect(error.details[0]).not.toContain('"flat"');
  });

  it('nennt die Datei als Fundstelle, wenn die Struktur nicht stimmt', () => {
    expect(errorOf(null).details[0]).toMatch(/^\(Datei\): /);
  });

  it('ermittelt den ersten Tag aus Tagen und Sammelbuchungen', () => {
    const [withDays, empty] = parseImport(
      file([
        {
          name: 'A',
          days: [{ date: '2026-09-14', amount: 1 }],
          multiDays: [{ dates: ['2026-09-13', '2026-09-12'], amount: 1 }],
        },
        { name: 'B', posts: [{ category: 'bonus', amount: 1 }] },
      ]),
    );
    expect(withDays && firstDateOf(withDays)).toBe('2026-09-12');
    expect(empty && firstDateOf(empty)).toBeUndefined();
  });
});
