import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOAST_DURATION_MS, ToastProvider, useToast } from './Toast.tsx';

function Trigger({
  text,
  action,
}: {
  readonly text: string;
  readonly action?: { readonly label: string; readonly onSelect: () => void };
}) {
  const show = useToast();
  return (
    <button
      type="button"
      onClick={() => {
        show(action ? { text, action } : { text });
      }}
    >
      zeigen
    </button>
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe('[FA-BUC-08] Toast', () => {
  it('verschwindet nach 5 Sekunden', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Trigger text="Gespeichert" />
      </ToastProvider>,
    );
    act(() => {
      screen.getByRole('button', { name: 'zeigen' }).click();
    });
    expect(screen.getByRole('status')).toHaveTextContent('Gespeichert');
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS - 1);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Gespeichert');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('[NFA-BAR-03] hält an, solange „Rückgängig“ den Fokus hat oder der Zeiger darauf liegt', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Trigger
          text="Buchung gelöscht"
          action={{ label: 'Rückgängig', onSelect: () => undefined }}
        />
      </ToastProvider>,
    );
    act(() => {
      screen.getByRole('button', { name: 'zeigen' }).click();
    });
    const toast = screen.getByRole('status');
    const undo = screen.getByRole('button', { name: 'Rückgängig' });

    act(() => {
      undo.focus();
    });
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS * 3);
    });
    expect(toast).toHaveTextContent('Buchung gelöscht');

    act(() => {
      undo.blur();
      fireEvent.pointerEnter(toast.firstElementChild ?? toast);
    });
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS * 3);
    });
    expect(toast).toHaveTextContent('Buchung gelöscht');

    act(() => {
      fireEvent.pointerLeave(toast.firstElementChild ?? toast);
    });
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS);
    });
    expect(toast).toBeEmptyDOMElement();
  });

  it('ohne Provider passiert nichts', () => {
    render(<Trigger text="x" />);
    act(() => {
      screen.getByRole('button', { name: 'zeigen' }).click();
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
