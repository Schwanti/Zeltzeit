/** Anzeigetexte für die stabilen Schlüssel aus dem Core (NFA-ERW-09). */
import {
  FEST_KINDS,
  PAY_MODELS,
  type Category,
  type FestKind,
  type FestStatus,
  type PayModel,
  type ShiftRole,
} from '@zeltzeit/core';
import { t, type MessageKey } from '../../i18n/index.ts';

const KIND_KEYS: Record<FestKind, MessageKey> = {
  folk_festival: 'festKind.folk_festival',
  cellar_festival: 'festKind.cellar_festival',
  wedding: 'festKind.wedding',
  corporate_event: 'festKind.corporate_event',
  christmas_market: 'festKind.christmas_market',
  bar_service: 'festKind.bar_service',
  other: 'festKind.other',
};

const PAY_MODEL_KEYS: Record<PayModel, MessageKey> = {
  commission: 'payModel.commission',
  hourly: 'payModel.hourly',
  flat: 'payModel.flat',
  mixed: 'payModel.mixed',
};

const STATUS_KEYS: Record<FestStatus, MessageKey> = {
  running: 'festStatus.running',
  awaiting_back_payment: 'festStatus.awaiting_back_payment',
  closed: 'festStatus.closed',
};

const CATEGORY_KEYS: Record<Category, MessageKey> = {
  daily_earnings: 'category.daily_earnings',
  commission: 'category.commission',
  wage: 'category.wage',
  tip_received: 'category.tip_received',
  back_payment: 'category.back_payment',
  bonus: 'category.bonus',
  other_income: 'category.other_income',
  tip_out: 'category.tip_out',
  cutlery_fee: 'category.cutlery_fee',
  penalty: 'category.penalty',
  accommodation: 'category.accommodation',
  travel: 'category.travel',
  other_expense: 'category.other_expense',
  tax_withheld: 'category.tax_withheld',
};

const ROLE_KEYS: Record<ShiftRole, MessageKey> = {
  server: 'shiftRole.server',
  busser: 'shiftRole.busser',
  bar: 'shiftRole.bar',
  other: 'shiftRole.other',
};

export const shiftRoleLabel = (role: ShiftRole) => t(ROLE_KEYS[role]);
export const categoryLabel = (category: Category) => t(CATEGORY_KEYS[category]);
export const festKindLabel = (kind: FestKind) => t(KIND_KEYS[kind]);
export const payModelLabel = (model: PayModel) => t(PAY_MODEL_KEYS[model]);
export const festStatusLabel = (status: FestStatus) => t(STATUS_KEYS[status]);

export const FEST_KIND_OPTIONS = FEST_KINDS.map((value) => ({
  value,
  label: festKindLabel(value),
}));
/**
 * Vergütungen zur Auswahl. „Provision und Lohn“ kommt im Alltag nicht vor und wird nur
 * angeboten, wenn ein Fest oder die Vorgabe sie schon hat (ältere Daten bleiben gültig).
 */
const OFFERED_PAY_MODELS: readonly PayModel[] = PAY_MODELS.filter((model) => model !== 'mixed');

export function payModelOptions(current?: PayModel) {
  const models =
    current !== undefined && !OFFERED_PAY_MODELS.includes(current)
      ? [...OFFERED_PAY_MODELS, current]
      : OFFERED_PAY_MODELS;
  return models.map((value) => ({ value, label: payModelLabel(value) }));
}
