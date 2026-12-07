/**
 * Tags einer Schicht (FA-SCH-06): frei wählbare Rollen und Schichtarten wie
 * „Bedienung“, „Schänke“ oder „Mittelschicht“. Ersetzen seit Datenformat 2 die feste
 * Rolle und den Freitext „Schichtart“.
 */

export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 30;

const key = (tag: string) => tag.toLocaleLowerCase('de-DE');

/** Leerzeichen bereinigen, Leeres und Doppelte weglassen, Länge und Anzahl begrenzen. */
export function normalizeTags(tags: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    if (typeof raw !== 'string') continue;
    const tag = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_TAG_LENGTH).trim();
    if (tag === '' || seen.has(key(tag))) continue;
    seen.add(key(tag));
    result.push(tag);
    if (result.length === MAX_TAGS) break;
  }
  return result;
}

/**
 * Bezeichnungen der früheren festen Rollen. Sie werden beim Umwandeln alter Daten zu
 * Tags; dieselbe Zuordnung steht in der Server-Migration `schicht_tags`.
 */
export const LEGACY_ROLE_TAGS: Readonly<Record<string, string>> = {
  server: 'Bedienung',
  busser: 'Abräumer',
  bar: 'Schänke',
  other: 'Sonstiges',
};

/** Tags aus Rolle und Schichtart des Datenformats 1. */
export function legacyShiftTags(role: unknown, roleNote: unknown): string[] {
  const fromRole = typeof role === 'string' ? LEGACY_ROLE_TAGS[role] : undefined;
  return normalizeTags([fromRole, roleNote]);
}

/** Alle benutzten Tags, die häufigsten zuerst (Vorschläge bei der Auswahl). */
export function rankTags(tagLists: readonly (readonly string[])[]): string[] {
  const counts = new Map<string, { tag: string; count: number }>();
  for (const tags of tagLists) {
    for (const tag of normalizeTags(tags)) {
      const entry = counts.get(key(tag));
      if (entry) entry.count += 1;
      else counts.set(key(tag), { tag, count: 1 });
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'de-DE'))
    .map((entry) => entry.tag);
}
