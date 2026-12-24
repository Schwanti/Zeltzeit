/**
 * Öffentliche Schnittstelle von @zeltzeit/core.
 * Apps importieren ausschließlich über diesen Einstiegspunkt (ESLint-Regel, M0-04).
 */

export const APP_NAME = 'Zeltzeit';

export {
  MAX_INPUT_AMOUNT,
  ZERO_CENT,
  cent,
  divideCents,
  formatAmount,
  parseAmount,
  prorateHourly,
  subtractCents,
  sumCents,
  type AmountParseError,
  type AmountParseResult,
  type Cent,
  type FormatAmountOptions,
} from './domain/money.ts';

export {
  MAX_RANGE_DAYS,
  WORKDAY_START_HOUR,
  addDays,
  daysBetween,
  datesBetween,
  isIsoDate,
  isLocalTime,
  isTimestamp,
  isoDate,
  localTime,
  shiftMinutes,
  toIsoDate,
  toTimestamp,
  workdayOf,
  yearOf,
  type IsoDate,
  type LocalTime,
  type Timestamp,
} from './domain/time.ts';

export {
  CATEGORIES,
  CATEGORY_DIRECTIONS,
  CERTAINTIES,
  FEST_KINDS,
  FEST_STATUSES,
  PAY_MODELS,
  SELECTABLE_PAY_MODELS,
  SHIFT_ROLES,
  SHIFT_STATUSES,
  active,
  defaultDailyCategory,
  directionOf,
  usesHourlyRate,
  type BaseRecord,
  type Category,
  type Certainty,
  type Direction,
  type Distribution,
  type Entry,
  type Fest,
  type FestKind,
  type HourlyPay,
  type FestStatus,
  type Id,
  type ManualShare,
  type PayModel,
  type Shift,
  type ShiftRole,
  type ShiftStatus,
} from './domain/model.ts';

export {
  InvalidStatusTransitionError,
  canTransition,
  transitionFestStatus,
  type FestStatusEvent,
} from './domain/festStatus.ts';

export {
  calculateFest,
  dailyFigures,
  distributeEvenly,
  festYear,
  isCounted,
  isValidManualDistribution,
  sharesOf,
  summarizeYears,
  type DayEntryShare,
  type DayFigures,
  type FestFigures,
  type PeriodSummary,
  type YearSummary,
} from './domain/calc.ts';

export {
  SCHEMA_VERSION,
  amountSchema,
  centSchema,
  entrySchema,
  festSchema,
  idSchema,
  isoDateSchema,
  localTimeSchema,
  ownerIdSchema,
  shiftSchema,
  timestampSchema,
} from './domain/schemas.ts';

export { UUID_V7_RANDOM_BYTES, uuidV7 } from './domain/uuid.ts';

export {
  MAX_HOURS,
  formatHours,
  hourlyAmount,
  parseHours,
  type HoursError,
  type HoursParseResult,
} from './domain/hours.ts';

export {
  SYNC_PAGE_SIZE,
  SYNC_REWIND_MS,
  createSync,
  parseSyncState,
  rewindCursor,
  type Sync,
  type SyncDependencies,
  type SyncResult,
  type SyncState,
} from './application/sync.ts';

export {
  createDeleteAccount,
  type DeleteAccount,
  type DeleteAccountDependencies,
} from './application/deleteAccount.ts';

export { isNewerVersion, isSameVersion } from './domain/sync.ts';

export {
  AUTO_BACKUP_INTERVAL_MS,
  createAutoBackup,
  isBackupDue,
  type AutoBackup,
  type AutoBackupDependencies,
  type AutoBackupResult,
} from './application/autoBackup.ts';

export {
  AuthError,
  type AuthErrorCode,
  type AuthPort,
  type AuthState,
  type AuthUser,
  ConflictError,
  type Clock,
  type BackupStore,
  type DeviceSettingsStore,
  type StoredBackup,
  type RemoteRecord,
  type RemoteStore,
  type SyncCursor,
  type SyncStateStore,
  type SyncTable,
  type StoragePersistence,
  type StorageStatus,
  type CurrentUser,
  type EntryRepository,
  type FestRepository,
  type GetOptions,
  type IdGenerator,
  type Logger,
  type RecordChange,
  type Repository,
  type ShiftRepository,
  type TransactionRunner,
  type Unsubscribe,
  type SignupMode,
} from './ports/index.ts';

export {
  createUseCases,
  type AddDayEntryInput,
  type AddFestEntryInput,
  type AddMultiDayEntryInput,
  type Dashboard,
  type DashboardFest,
  type EntryExportRow,
  type SettingsChanges,
  type DayShare,
  type EntryDetails,
  type ShiftDetails,
  type ShiftTimes,
  type UpdateShiftInput,
  type UpdateEntryInput,
  type CreateFestInput,
  type Dependencies,
  type FestDetails,
  type FestListItem,
  type ImportSummary,
  type Overview,
  type Report,
  type ReportYear,
  type Today,
  type CheckEntryInput,
  type UpdateFestInput,
  type UseCases,
} from './application/useCases.ts';

export {
  bestDay,
  bestFest,
  compareWithPreviousYear,
  datedAmounts,
  deductionsByCategory,
  monthlyNet,
  netOf,
  sameDayPreviousYear,
  weekdayAverages,
  weekdayOf,
  type DatedAmount,
  type WeekdayAverage,
  type YearComparison,
} from './domain/stats.ts';
export {
  categoryTotals,
  changeOf,
  compareFullYears,
  festComparisons,
  festNameKey,
  type CategoryTotal,
  type CategoryTotals,
  type Change,
  type ComparedFest,
  type FestComparison,
  type FullYearComparison,
  type YearFiguresWithAverage,
} from './domain/compare.ts';

export {
  HIGH_AMOUNT_FACTOR,
  IDLE_DAYS,
  MIN_WORKDAYS_FOR_AVERAGE,
  endSuggestion,
  entryHints,
  festTemplate,
  lastActivity,
  type EntryHint,
  type FestTemplate,
} from './domain/hints.ts';

export {
  DEFAULT_SETTINGS,
  THEMES,
  parseSettings,
  type DeviceSettings,
  type Theme,
} from './domain/settings.ts';

export { csvAmount, csvDate, toCsv } from './domain/csv.ts';

export {
  matchFestSearch,
  type FestSearchMatch,
  type SearchableFest,
} from './application/festSearch.ts';

export { NotFoundError, ValidationError, type ValidationIssue } from './application/errors.ts';

export {
  BACKUP_FORMAT,
  BACKUP_MIGRATIONS,
  BackupError,
  migrateBackup,
  parseBackup,
  summarizeBackup,
  type Backup,
  type BackupErrorCode,
  type BackupMigration,
} from './domain/backup.ts';

export {
  IMPORT_FORMAT,
  IMPORT_VERSION,
  ImportError,
  firstDateOf,
  parseImport,
  type ImportedEntry,
  type ImportedFest,
} from './domain/importFormat.ts';
