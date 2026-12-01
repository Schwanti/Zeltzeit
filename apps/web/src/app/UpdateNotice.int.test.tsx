/** Update-Hinweis (FA-APP-02): neu geladen wird nur auf Bestätigung. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UPDATE_CHECK_MS, UpdateNotice } from './UpdateNotice.tsx';

const pwa = vi.hoisted(() => ({
  needRefresh: false,
  updateServiceWorker: vi.fn(() => Promise.resolve()),
  options: undefined as
    | {
        onRegisteredSW?: (
          url: string,
          registration: { update: () => Promise<void> } | undefined,
        ) => void;
      }
    | undefined,
}));

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: (options: typeof pwa.options) => {
    pwa.options = options;
    return {
      needRefresh: [pwa.needRefresh, () => undefined],
      offlineReady: [false, () => undefined],
      updateServiceWorker: pwa.updateServiceWorker,
    };
  },
}));

beforeEach(() => {
  pwa.needRefresh = false;
  pwa.updateServiceWorker.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('[FA-APP-02] Update-Hinweis', () => {
  it('erscheint nur, wenn eine neue Version bereitliegt', () => {
    render(<UpdateNotice />);
    expect(screen.queryByText('Neue Version verfügbar.')).not.toBeInTheDocument();
  });

  it('lädt erst auf „Neu laden“ neu', async () => {
    const user = userEvent.setup();
    pwa.needRefresh = true;
    render(<UpdateNotice />);
    expect(screen.getByRole('status')).toHaveTextContent('Neue Version verfügbar.');
    expect(pwa.updateServiceWorker).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Neu laden' }));
    expect(pwa.updateServiceWorker).toHaveBeenCalledWith(true);
  });

  it('lässt sich auf später verschieben', async () => {
    const user = userEvent.setup();
    pwa.needRefresh = true;
    render(<UpdateNotice />);
    await user.click(screen.getByRole('button', { name: 'Später' }));
    expect(screen.queryByText('Neue Version verfügbar.')).not.toBeInTheDocument();
    expect(pwa.updateServiceWorker).not.toHaveBeenCalled();
  });

  it('sucht stündlich nach einer neuen Version', () => {
    vi.useFakeTimers();
    render(<UpdateNotice />);
    const update = vi.fn(() => Promise.resolve());
    pwa.options?.onRegisteredSW?.('sw.js', { update });
    pwa.options?.onRegisteredSW?.('sw.js', undefined);
    vi.advanceTimersByTime(UPDATE_CHECK_MS * 2);
    expect(update).toHaveBeenCalledTimes(2);
  });
});
