import { describe, expect, it } from 'vitest';
import { APP_NAME } from './index.ts';

describe('@zeltzeit/core', () => {
  it('exportiert den App-Namen', () => {
    expect(APP_NAME).toBe('Zeltzeit');
  });

  it('läuft mit fester Zeitzone Europe/Berlin', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('Europe/Berlin');
  });
});
