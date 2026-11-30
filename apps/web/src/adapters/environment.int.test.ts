import { afterEach, describe, expect, it, vi } from 'vitest';
import { consoleLogger } from './environment.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('[NFA-ERW-13] consoleLogger', () => {
  it.each(['info', 'warn', 'error'] as const)('schreibt „%s“ mit und ohne Details', (level) => {
    const spy = vi.spyOn(console, level).mockImplementation(() => undefined);
    consoleLogger[level]('Meldung', { festId: 'x' });
    consoleLogger[level]('Ohne Details');
    expect(spy.mock.calls).toEqual([
      ['Meldung', { festId: 'x' }],
      ['Ohne Details', ''],
    ]);
  });
});
