import { describe, expect, it } from 'vitest';
import {
  InvalidStatusTransitionError,
  canTransition,
  transitionFestStatus,
  type FestStatusEvent,
} from './festStatus.ts';
import type { FestStatus } from './model.ts';

const END_WITH = { type: 'end', expectsBackPayment: true } as const;
const END_WITHOUT = { type: 'end', expectsBackPayment: false } as const;
const CLOSE = { type: 'close' } as const;
const REOPEN_RUNNING = { type: 'reopen', to: 'running' } as const;
const REOPEN_AWAITING = { type: 'reopen', to: 'awaiting_back_payment' } as const;

describe('[FA-FEST-04] Fest-Status', () => {
  it.each<[FestStatus, FestStatusEvent, FestStatus]>([
    ['running', END_WITH, 'awaiting_back_payment'],
    ['running', END_WITHOUT, 'closed'],
    ['awaiting_back_payment', CLOSE, 'closed'],
    ['closed', REOPEN_RUNNING, 'running'],
    ['closed', REOPEN_AWAITING, 'awaiting_back_payment'],
  ])('%s + %o → %s', (from, event, to) => {
    expect(canTransition(from, event)).toBe(true);
    expect(transitionFestStatus(from, event)).toBe(to);
  });

  it.each<[FestStatus, FestStatusEvent]>([
    ['awaiting_back_payment', END_WITH],
    ['closed', END_WITHOUT],
    ['running', CLOSE],
    ['closed', CLOSE],
    ['running', REOPEN_RUNNING],
    ['awaiting_back_payment', REOPEN_RUNNING],
  ])('verbietet %s + %o', (from, event) => {
    expect(canTransition(from, event)).toBe(false);
    expect(() => transitionFestStatus(from, event)).toThrow(InvalidStatusTransitionError);
  });

  it('nennt Status und Ereignis in der Fehlermeldung', () => {
    try {
      transitionFestStatus('running', CLOSE);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidStatusTransitionError);
      const typed = error as InvalidStatusTransitionError;
      expect(typed.from).toBe('running');
      expect(typed.event).toBe('close');
      expect(typed.name).toBe('InvalidStatusTransitionError');
    }
  });
});
