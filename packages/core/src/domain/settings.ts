/**
 * Einstellungen dieses Geräts (FA-APP-03, FA-APP-04). Siehe ADR 0010.
 * Die frühere Backup-Erinnerung ist durch automatische Sicherungen ersetzt (ADR 0013).
 */
import { z } from 'zod';
import { PAY_MODELS, type PayModel } from './model.ts';
import { isTimestamp, type Timestamp } from './time.ts';

export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export interface DeviceSettings {
  /** Vorbelegung der Vergütung beim Anlegen eines Festes. */
  readonly defaultPayModel: PayModel;
  /** Darstellung: wie das System, hell oder dunkel. */
  readonly theme: Theme;
  /** Zeitpunkt des letzten Backups dieses Geräts (Datei oder automatisch). */
  readonly lastBackupAt: Timestamp | null;
  /**
   * Entscheidung über Daten aus der Zeit vor den Konten (FA-KON-06):
   * übernommen, bewusst auf dem Gerät gelassen, oder noch nicht gefragt.
   */
  readonly localDataAdoption: 'adopted' | 'declined' | null;
}

export const DEFAULT_SETTINGS: DeviceSettings = {
  defaultPayModel: 'commission',
  theme: 'system',
  lastBackupAt: null,
  localDataAdoption: null,
};

const timestamp = z.custom<Timestamp>(isTimestamp).nullable();

/**
 * Gespeicherte Einstellungen tolerant lesen: Unbekanntes oder Kaputtes fällt auf den
 * Standardwert zurück, damit eine beschädigte Einstellung nie den Start verhindert.
 */
export function parseSettings(raw: unknown): DeviceSettings {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const field = <T>(schema: z.ZodType<T>, key: keyof DeviceSettings, fallback: T): T => {
    const result = schema.safeParse(source[key]);
    return result.success ? result.data : fallback;
  };
  return {
    defaultPayModel: field(z.enum(PAY_MODELS), 'defaultPayModel', DEFAULT_SETTINGS.defaultPayModel),
    theme: field(z.enum(THEMES), 'theme', DEFAULT_SETTINGS.theme),
    lastBackupAt: field(timestamp, 'lastBackupAt', null),
    localDataAdoption: field(z.enum(['adopted', 'declined']).nullable(), 'localDataAdoption', null),
  };
}
