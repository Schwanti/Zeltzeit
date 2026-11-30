/**
 * Backup und CSV als Datei anbieten (FA-DAT-01, FA-DAT-04). Gemeinsam genutzt von
 * Einstellungen, Backup-Erinnerung und Fehlerseite.
 */
import {
  CATEGORY_DIRECTIONS,
  csvAmount,
  csvDate,
  subtractCents,
  toCsv,
  toIsoDate,
  ZERO_CENT,
  type Certainty,
  type EntryExportRow,
} from '@zeltzeit/core';
import { useUseCases } from '../../app/UseCasesContext.tsx';
import { t, type MessageKey } from '../../i18n/index.ts';
import { downloadText } from '../../ui/download.ts';
import { categoryLabel } from '../feste/labels.ts';

const DIRECTION_KEYS = {
  income: 'csv.income',
  expense: 'csv.expense',
  info: 'csv.info',
} as const satisfies Record<string, MessageKey>;

const CERTAINTY_KEYS: Record<Certainty, MessageKey> = {
  confirmed: 'csv.confirmed',
  estimated: 'csv.estimated',
  hypothetical: 'csv.hypothetical',
};

/** Eine Zeile pro Buchung; Ausgaben mit negativem Betrag, Info-Posten positiv. */
export function entriesCsv(rows: readonly EntryExportRow[]): string {
  return toCsv(
    [
      t('csv.fest'),
      t('csv.year'),
      t('csv.dates'),
      t('csv.category'),
      t('csv.direction'),
      t('csv.amount'),
      t('csv.certainty'),
      t('csv.note'),
    ],
    rows.map(({ fest, year, dates, entry }) => {
      const direction = CATEGORY_DIRECTIONS[entry.category];
      const amount =
        direction === 'expense' ? subtractCents(ZERO_CENT, entry.amount) : entry.amount;
      return [
        fest.name,
        String(year),
        dates.map(csvDate).join(', '),
        categoryLabel(entry.category),
        t(DIRECTION_KEYS[direction]),
        csvAmount(amount),
        t(CERTAINTY_KEYS[entry.certainty]),
        entry.note ?? '',
      ];
    }),
  );
}

export function useExports() {
  const useCases = useUseCases();
  return {
    async backup(): Promise<void> {
      const backup = await useCases.exportBackup();
      const date = toIsoDate(new Date(backup.exportedAt));
      downloadText(
        `zeltzeit-backup-${date}.json`,
        JSON.stringify(backup, null, 2),
        'application/json',
      );
    },
    async csv(): Promise<void> {
      const rows = await useCases.exportEntryRows();
      const date = useCases.currentWorkday();
      downloadText(`zeltzeit-buchungen-${date}.csv`, entriesCsv(rows), 'text/csv;charset=utf-8');
    },
  };
}
