/** Übernahme der Daten aus der Zeit vor den Konten (FA-KON-06). Alle Daten erfunden. */
import { describe, expect, it } from 'vitest';
import type { Id } from '../domain/model.ts';
import { ownerIdSchema } from '../domain/schemas.ts';
import { euro } from '../testing/builders.ts';
import { createInMemoryAdapters } from '../testing/inMemory.ts';
import { createUseCases } from './useCases.ts';

const LOCAL = '01900000-0000-7000-8000-00000000beef' as Id;
const ACCOUNT = '5b3a1f0e-1c2d-4e5f-8a9b-0c1d2e3f4a5b' as Id;

/** Zwei Sichten auf dieselbe Datenbank: früherer lokaler Nutzer und Konto. */
function setup() {
  const adapters = createInMemoryAdapters(LOCAL);
  const local = createUseCases(adapters);
  const account = createUseCases({ ...adapters, currentUser: { id: () => ACCOUNT } });
  return { adapters, local, account };
}

describe('ownerIdSchema', () => {
  it('akzeptiert UUIDv4 aus Supabase und UUIDv7 des lokalen Nutzers', () => {
    expect(ownerIdSchema.safeParse(ACCOUNT).success).toBe(true);
    expect(ownerIdSchema.safeParse(LOCAL).success).toBe(true);
    expect(ownerIdSchema.safeParse('keine-uuid').success).toBe(false);
  });
});

describe('[FA-KON-06] Lokale Daten ins Konto übernehmen', () => {
  async function withLocalData() {
    const app = setup();
    const fest = await app.local.createFest({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
    });
    await app.local.addDayEntry({ festId: fest.id, amount: euro(333) });
    const { entry } = await app.local.addDayEntry({
      festId: fest.id,
      amount: euro(11),
      category: 'tip_out',
    });
    await app.local.deleteEntry(entry.id);
    return { ...app, fest };
  }

  it('nennt Anzahl Feste und Buchungen, solange nicht entschieden', async () => {
    const { account, local } = await withLocalData();
    expect(await account.inspectLocalData(LOCAL)).toEqual({ fests: 1, entries: 1 });
    // Kein früherer Nutzer, keine Daten oder derselbe Nutzer: nichts zu fragen.
    expect(await local.inspectLocalData(LOCAL)).toBeNull();
    expect(await account.inspectLocalData('01900000-0000-7000-8000-000000000001' as Id)).toBeNull();
  });

  it('übernimmt alle Datensätze mit gleicher ID, neuer ownerId und höherer Revision', async () => {
    const { account, local, adapters, fest } = await withLocalData();
    await account.createFest({ name: 'Hochzeit Muster', kind: 'wedding' });

    await account.adoptLocalData(LOCAL);

    const overview = await account.getOverview();
    expect(overview.fests.map((f) => f.fest.name).sort()).toEqual([
      'Hochzeit Muster',
      'Volksfest Musterstadt',
    ]);
    expect(overview.total.net).toBe(euro(333));
    const moved = await adapters.fests.get(ACCOUNT, fest.id);
    expect(moved).toMatchObject({ ownerId: ACCOUNT, rev: 2 });
    expect(await adapters.entries.listAll(ACCOUNT)).toHaveLength(2);
    expect((await local.getOverview()).fests).toEqual([]);
    expect(await account.inspectLocalData(LOCAL)).toBeNull();
    expect(adapters.logger.records.at(-1)).toMatchObject({
      message: 'Lokale Daten ins Konto übernommen',
      details: { fests: 1, shifts: 1, entries: 2 },
    });
  });

  it('fragt nach dem Ablehnen nicht mehr und lässt die Daten auf dem Gerät', async () => {
    const { account, local } = await withLocalData();
    await account.declineLocalData();
    expect(await account.inspectLocalData(LOCAL)).toBeNull();
    expect((await local.getOverview()).fests).toHaveLength(1);
  });

  it('tut nichts für denselben Nutzer oder ohne Daten', async () => {
    const { local, account, adapters } = setup();
    await local.adoptLocalData(LOCAL);
    await account.adoptLocalData(LOCAL);
    expect(await adapters.fests.listAll(ACCOUNT)).toEqual([]);
  });
});
