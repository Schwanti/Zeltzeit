/**
 * UUIDv7 nach RFC 9562 (NFA-ERW-02): 48 Bit Zeitstempel in Millisekunden, danach Zufall.
 * IDs sind dadurch weltweit eindeutig und zeitlich sortierbar, ohne zentrale Vergabe.
 *
 * Die Zufallsbytes werden von außen übergeben, damit @zeltzeit/core keine
 * Browser- oder Node-APIs braucht (ADR 0009). Adapter liefern sie z. B. über
 * `crypto.getRandomValues`.
 */
import type { Id } from './model.ts';

/** Anzahl Zufallsbytes, die `uuidV7` braucht (74 Bit, auf ganze Bytes aufgerundet). */
export const UUID_V7_RANDOM_BYTES = 10;

const MAX_TIMESTAMP = 2 ** 48 - 1;

export function uuidV7(unixMs: number, random: Uint8Array): Id {
  if (!Number.isInteger(unixMs) || unixMs < 0 || unixMs > MAX_TIMESTAMP) {
    throw new RangeError(`Ungültiger Zeitstempel für UUIDv7: ${String(unixMs)}`);
  }
  if (random.length !== UUID_V7_RANDOM_BYTES) {
    throw new RangeError(`UUIDv7 braucht genau ${String(UUID_V7_RANDOM_BYTES)} Zufallsbytes`);
  }

  const bytes = new Uint8Array(16);
  const out = new DataView(bytes.buffer);
  const rnd = new DataView(random.buffer, random.byteOffset, random.byteLength);
  // Bytes 0–5: Zeitstempel big-endian (48 Bit = 16 + 32 Bit).
  out.setUint16(0, Math.floor(unixMs / 2 ** 32));
  out.setUint32(2, unixMs % 2 ** 32);
  out.setUint8(6, 0x70 | (rnd.getUint8(0) & 0x0f)); // Version 7
  out.setUint8(7, rnd.getUint8(1));
  out.setUint8(8, 0x80 | (rnd.getUint8(2) & 0x3f)); // Variante 10xx
  bytes.set(random.subarray(3), 9);

  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` as Id;
}
