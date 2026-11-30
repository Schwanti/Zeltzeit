/**
 * Lebenszyklus eines Festes (Konzept, Abschnitt 4; FA-FEST-04, -05, -08).
 *
 *   running ──end(Nachzahlung erwartet)──► awaiting_back_payment ──close──► closed
 *   running ──end(keine Nachzahlung)─────────────────────────────────────► closed
 *   closed  ──reopen──► running | awaiting_back_payment
 *
 * Der Status ist reine Organisation und beeinflusst keine Rechenregel.
 */
import type { FestStatus } from './model.ts';

export type FestStatusEvent =
  | { readonly type: 'end'; readonly expectsBackPayment: boolean }
  | { readonly type: 'close' }
  | { readonly type: 'reopen'; readonly to: 'running' | 'awaiting_back_payment' };

export class InvalidStatusTransitionError extends Error {
  constructor(
    readonly from: FestStatus,
    readonly event: FestStatusEvent['type'],
  ) {
    super(`Übergang „${event}“ ist im Status „${from}“ nicht erlaubt`);
    this.name = 'InvalidStatusTransitionError';
  }
}

/** Nächster Status oder `undefined`, wenn der Übergang nicht erlaubt ist. */
function next(from: FestStatus, event: FestStatusEvent): FestStatus | undefined {
  switch (event.type) {
    case 'end':
      if (from !== 'running') return undefined;
      return event.expectsBackPayment ? 'awaiting_back_payment' : 'closed';
    case 'close':
      return from === 'awaiting_back_payment' ? 'closed' : undefined;
    case 'reopen':
      return from === 'closed' ? event.to : undefined;
  }
}

export function canTransition(from: FestStatus, event: FestStatusEvent): boolean {
  return next(from, event) !== undefined;
}

/** Wendet einen Übergang an und wirft bei unerlaubten Übergängen. */
export function transitionFestStatus(from: FestStatus, event: FestStatusEvent): FestStatus {
  const to = next(from, event);
  if (to === undefined) throw new InvalidStatusTransitionError(from, event.type);
  return to;
}
