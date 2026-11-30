import { describe, expect, it } from 'vitest';
import { FixedClock, MemoryLogger, createInMemoryAdapters } from './inMemory.ts';
import { describeRepositoryContract } from './repositoryContract.ts';

describeRepositoryContract('In-Memory', () => createInMemoryAdapters());

describe('In-Memory-Hilfen', () => {
  it('verschachtelte Transaktionen laufen in der äußeren mit', async () => {
    const { transaction } = createInMemoryAdapters();
    const result = await transaction.run(() => transaction.run(() => Promise.resolve('innen')));
    expect(result).toBe('innen');
  });

  it('FixedClock läuft nur auf Anweisung', () => {
    const clock = new FixedClock(new Date('2026-09-11T20:00:00Z'));
    clock.advance(60_000);
    expect(clock.now().toISOString()).toBe('2026-09-11T20:01:00.000Z');
    clock.set(new Date('2027-01-01T00:00:00Z'));
    expect(clock.now().toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(new FixedClock().now().toISOString()).toBe('2026-09-11T20:00:00.000Z');
  });

  it('IdGenerator erzeugt eindeutige, sortierbare UUIDv7', () => {
    const { ids, clock } = createInMemoryAdapters();
    const first = ids.next();
    const second = ids.next();
    clock.advance(1);
    const third = ids.next();
    expect(new Set([first, second, third]).size).toBe(3);
    expect([third, first, second].sort()).toEqual([first, second, third]);
  });

  it('MemoryLogger sammelt Einträge nach Stufe', () => {
    const logger = new MemoryLogger();
    logger.info('a');
    logger.warn('b', { x: 1 });
    logger.error('c');
    expect(logger.records.map((r) => r.level)).toEqual(['info', 'warn', 'error']);
  });
});
