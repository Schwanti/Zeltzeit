import { describe, expect, it } from 'vitest';
import { csvAmount, csvDate, toCsv } from './csv.ts';
import { cent } from './money.ts';
import { isoDate } from './time.ts';

describe('[FA-DAT-04] CSV', () => {
  it('schreibt BOM, Semikolon und CRLF', () => {
    expect(toCsv(['a', 'b'], [['1', '2']])).toBe('﻿a;b\r\n1;2\r\n');
  });

  it('setzt Felder mit Trenner, Anführungszeichen oder Zeilenumbruch in Anführungszeichen', () => {
    expect(toCsv(['x'], [['Box 7; Küche'], ['sagte "ok"'], ['zwei\nZeilen']])).toBe(
      '﻿x\r\n"Box 7; Küche"\r\n"sagte ""ok"""\r\n"zwei\nZeilen"\r\n',
    );
  });

  it('entschärft Formeln, lässt negative Zahlen aber stehen', () => {
    expect(toCsv(['x'], [['=SUMME(A1)'], ['+1'], ['@x'], ['-12,50'], ['-abc']])).toBe(
      "﻿x\r\n'=SUMME(A1)\r\n'+1\r\n'@x\r\n-12,50\r\n'-abc\r\n",
    );
  });

  it('Beträge mit Dezimalkomma ohne Tausenderpunkt', () => {
    expect(csvAmount(cent(123456))).toBe('1234,56');
    expect(csvAmount(cent(-5))).toBe('-0,05');
    expect(csvAmount(cent(0))).toBe('0,00');
  });

  it('Datum im deutschen Format', () => {
    expect(csvDate(isoDate('2026-09-04'))).toBe('04.09.2026');
  });
});
