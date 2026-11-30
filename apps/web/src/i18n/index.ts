/**
 * Zugriff auf den Sprachkatalog (NFA-ERW-10). Heute nur Deutsch; weitere Sprachen
 * werden als weitere Kataloge mit denselben Schlüsseln ergänzt.
 */
import { de, type MessageKey } from './de.ts';

export type { MessageKey };

export type MessageParams = Readonly<Record<string, string | number>>;

/** Ersetzt Platzhalter `{name}`; unbekannte Platzhalter bleiben sichtbar stehen. */
export function interpolate(template: string, params: MessageParams = {}): string {
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    name in params ? String(params[name]) : placeholder,
  );
}

/** Text zu einem Schlüssel, Platzhalter `{name}` werden ersetzt. */
export function t(key: MessageKey, params?: MessageParams): string {
  return interpolate(de[key], params);
}

/** Schlüssel-Basis, zu der es `.one` und `.other` gibt, z. B. `figures.workdays`. */
type PluralBase = {
  [K in MessageKey]: K extends `${infer B}.one` ? B : never;
}[MessageKey];

/** Einzahl oder Mehrzahl: Schlüssel `<basis>.one` bzw. `<basis>.other` mit `{count}`. */
export function plural(base: PluralBase, count: number): string {
  const key = `${base}.${count === 1 ? 'one' : 'other'}` as MessageKey;
  return t(key, { count });
}
