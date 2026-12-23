/**
 * Einstellungen dieses Geräts (FA-APP-03, FA-APP-04). Siehe ADR 0010.
 * Die frühere Backup-Erinnerung ist durch automatische Sicherungen ersetzt (ADR 0013).
 */
import * as z from 'zod/mini';
import { PAY_MODELS, type Id, type PayModel } from './model.ts';
import { isIsoDate, isTimestamp, type IsoDate, type Timestamp } from './time.ts';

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
  /**
   * „Läuft noch“ beim Vorschlag „Fest beenden“ (Regel 21): je Fest die letzte Aktivität
   * beim Ausblenden. Nur auf diesem Gerät, keine Geld-Angabe.
   */
  readonly endSuggestionDismissed: Readonly<Record<Id, IsoDate>>;
}

export const DEFAULT_SETTINGS: DeviceSettings = {
  defaultPayModel: 'commission',
  theme: 'system',
  lastBackupAt: null,
  localDataAdoption: null,
  endSuggestionDismissed: {},
};

const timestamp = z.nullable(z.custom<Timestamp>(isTimestamp));

/**
 * Gespeicherte Einstellungen tolerant lesen: Unbekanntes oder Kaputtes fällt auf den
 * Standardwert zurück, damit eine beschädigte Einstellung nie den Start verhindert.
 */
export function parseSettings(raw: unknown): DeviceSettings {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const field = <T>(schema: z.ZodMiniType<T>, key: keyof DeviceSettings, fallback: T): T => {
    const result = schema.safeParse(source[key]);
    return result.success ? result.data : fallback;
  };
  return {
    defaultPayModel: field(z.enum(PAY_MODELS), 'defaultPayModel', DEFAULT_SETTINGS.defaultPayModel),
    theme: field(z.enum(THEMES), 'theme', DEFAULT_SETTINGS.theme),
    lastBackupAt: field(timestamp, 'lastBackupAt', null),
    localDataAdoption: field(
      z.nullable(z.enum(['adopted', 'declined'])),
      'localDataAdoption',
      null,
    ),
    endSuggestionDismissed: field(
      z.record(z.string(), z.custom<IsoDate>(isIsoDate)) as z.ZodMiniType<Record<Id, IsoDate>>,
      'endSuggestionDismissed',
      {},
    ),
  };
}
