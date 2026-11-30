/** Anzeigetexte für die stabilen Schlüssel aus dem Core (NFA-ERW-09). */
import {
  FEST_KINDS,
  PAY_MODELS,
  type FestKind,
  type FestStatus,
  type PayModel,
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

export const festKindLabel = (kind: FestKind) => t(KIND_KEYS[kind]);
export const payModelLabel = (model: PayModel) => t(PAY_MODEL_KEYS[model]);
export const festStatusLabel = (status: FestStatus) => t(STATUS_KEYS[status]);

export const FEST_KIND_OPTIONS = FEST_KINDS.map((value) => ({
  value,
  label: festKindLabel(value),
}));
export const PAY_MODEL_OPTIONS = PAY_MODELS.map((value) => ({
  value,
  label: payModelLabel(value),
}));

/** Vergütungsmodelle mit Stundensatz. */
export const usesHourlyRate = (model: PayModel) => model === 'hourly' || model === 'mixed';
