import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { idSchema } from './schemas.ts';
import { UUID_V7_RANDOM_BYTES, uuidV7 } from './uuid.ts';

const zeros = new Uint8Array(UUID_V7_RANDOM_BYTES);
const ones = new Uint8Array(UUID_V7_RANDOM_BYTES).fill(0xff);

describe('[NFA-ERW-02] uuidV7', () => {
  it('kodiert Zeitstempel, Version und Variante nach RFC 9562', () => {
    // Beispiel aus RFC 9562, Anhang A.6: 2022-02-22 19:22:22 UTC = 0x017F22E279B0
    expect(uuidV7(0x017f22e279b0, zeros)).toBe('017f22e2-79b0-7000-8000-000000000000');
    expect(uuidV7(0x017f22e279b0, ones)).toBe('017f22e2-79b0-7fff-bfff-ffffffffffff');
  });

  it('liefert gültige IDs für das Schema', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 2 ** 48 - 1 }),
        fc.uint8Array({ minLength: UUID_V7_RANDOM_BYTES, maxLength: UUID_V7_RANDOM_BYTES }),
        (ms, random) => {
          expect(idSchema.safeParse(uuidV7(ms, random)).success).toBe(true);
        },
      ),
    );
  });

  it('ist bei steigender Zeit lexikografisch sortierbar', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 48 - 2 }), (ms) => {
        expect(uuidV7(ms, ones) < uuidV7(ms + 1, zeros)).toBe(true);
      }),
    );
  });

  it('nutzt Zufallsbytes auch aus Teilbereichen eines Puffers', () => {
    const buffer = new Uint8Array(20).fill(0xab);
    const slice = buffer.subarray(5, 5 + UUID_V7_RANDOM_BYTES);
    expect(uuidV7(0, slice)).toBe('00000000-0000-7bab-abab-abababababab');
  });

  it('lehnt ungültige Zeitstempel und falsche Zufallslängen ab', () => {
    expect(() => uuidV7(-1, zeros)).toThrow(RangeError);
    expect(() => uuidV7(1.5, zeros)).toThrow(RangeError);
    expect(() => uuidV7(2 ** 48, zeros)).toThrow(RangeError);
    expect(() => uuidV7(0, new Uint8Array(9))).toThrow(RangeError);
  });
});
