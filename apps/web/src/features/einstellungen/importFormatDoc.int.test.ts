/** Das Beispiel in docs/IMPORTFORMAT.md muss immer ein gültiger Import sein. */
import { parseImport } from '@zeltzeit/core';
import { describe, expect, it } from 'vitest';
import doc from '../../../../../docs/IMPORTFORMAT.md?raw';
import { IMPORT_FORMAT_URL } from './EinstellungenPage.tsx';

describe('[FA-DAT-09] Dokumentation des Import-Formats', () => {
  it('das Beispiel ist ein gültiger Import', () => {
    const example = /## Beispiel \(erfunden\)\n\n```json\n([\s\S]*?)\n```/.exec(doc)?.[1];
    expect(example).toBeDefined();
    const fests = parseImport(JSON.parse(example ?? '') as unknown);
    expect(fests.map((fest) => fest.name)).toEqual([
      'Volksfest Musterstadt',
      'Hochzeit Familie Muster',
    ]);
  });

  it('die Anleitung für eine KI lässt fehlende Daten erst erschließen, dann nachfragen', () => {
    const prompt = doc.split('## Anleitung für eine KI')[1] ?? '';
    expect(prompt).toContain('Fehlt bei einem Fest oder Tag das Datum, finde es selbst heraus');
    expect(prompt).toContain('Datum erschlossen');
    expect(prompt).toContain('Nur wenn du ein Datum so wirklich nicht herausfindest');
    expect(prompt).toContain('Wenn alles geklärt ist, gib nur das JSON aus.');
  });

  it('die App verlinkt genau diese Anleitung', () => {
    expect(IMPORT_FORMAT_URL).toMatch(/\/docs\/IMPORTFORMAT\.md$/);
    expect(doc).toContain(IMPORT_FORMAT_URL);
  });
});
