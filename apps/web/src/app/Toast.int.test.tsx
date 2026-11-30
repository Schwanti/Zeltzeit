import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOAST_DURATION_MS, ToastProvider, useToast } from './Toast.tsx';

function Trigger({ text }: { readonly text: string }) {
  const show = useToast();
  return (
    <button
      type="button"
      onClick={() => {
        show({ text });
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

  it('ohne Provider passiert nichts', () => {
    render(<Trigger text="x" />);
    act(() => {
      screen.getByRole('button', { name: 'zeigen' }).click();
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
