import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isoDate } from '@zeltzeit/core';
import { euro } from '@zeltzeit/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

const HINT = 'Zum Löschen einer Buchung nach links wischen.';

/** Erfundenes Fest: ein einfacher Tag, ein Tag mit Trinkgeld-Abgabe, eine Sammelbuchung. */
async function openFest() {
  const app = setupApp();
  const uc = app.useCases;
  const fest = await uc.createFest({ name: 'Volksfest Musterstadt', kind: 'folk_festival' });
  const day = (date: string, amount: number, extra: object = {}) =>
    uc.addDayEntry({ festId: fest.id, date: isoDate(date), amount: euro(amount), ...extra });
  await day('2026-09-11', 333);
  await day('2026-09-12', 155);
  await day('2026-09-12', 11, { category: 'tip_out' });
  await uc.addMultiDayEntry({
    festId: fest.id,
    dates: [isoDate('2026-09-13'), isoDate('2026-09-14'), isoDate('2026-09-15')],
    amount: euro(666),
  });
  const { router } = renderApp(`/feste/${fest.id}`, app);
  const days = within(await screen.findByRole('region', { name: 'Tage' }));
  return { days, router, path: `/feste/${fest.id}` };
}

interface SwipeOptions {
  readonly dx?: number;
  readonly dy?: number;
  readonly pointerType?: string;
}

function swipe(row: HTMLElement, { dx = -100, dy = 0, pointerType = 'touch' }: SwipeOptions = {}) {
  const at = (share: number) => ({
    pointerId: 1,
    isPrimary: true,
    pointerType,
    clientX: 300 + dx * share,
    clientY: 300 + dy * share,
  });
  fireEvent.pointerDown(row, at(0));
  fireEvent.pointerMove(row, at(0.5));
  fireEvent.pointerMove(row, at(1));
  fireEvent.pointerUp(row, at(1));
}

const deleteButton = () => screen.queryByRole('button', { name: 'Löschen' });

describe('[FA-BUC-14] Buchung in der Liste nach links wischen', () => {
  beforeEach(() => {
    localStorage.clear();
    // jsdom kennt keine Maße; so breit ist der Knopf im Browser mindestens.
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(80);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('löscht über den Knopf und holt mit „Rückgängig“ zurück', async () => {
    const user = userEvent.setup();
    const { days, router, path } = await openFest();
    expect(deleteButton()).not.toBeInTheDocument();

    swipe(days.getByRole('link', { name: /^Fr\s11\.09\./ }));
    // Wischen allein löscht nicht.
    expect(days.getByRole('link', { name: /^Fr\s11\.09\./ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Löschen' }));

    await waitFor(() => {
      expect(days.queryByRole('link', { name: /^Fr\s11\.09\./ })).not.toBeInTheDocument();
    });
    expect(router.state.location.pathname).toBe(path);
    expect(screen.getByRole('status')).toHaveTextContent('Buchung gelöscht');
    await user.click(screen.getByRole('button', { name: 'Rückgängig' }));
    expect(await days.findByRole('link', { name: /^Fr\s11\.09\..*333,00/ })).toBeInTheDocument();
  });

  it('geht auch bei Abzügen', async () => {
    const user = userEvent.setup();
    await openFest();
    const deductions = within(screen.getByRole('region', { name: 'Abzüge' }));
    swipe(deductions.getByRole('link', { name: /Trinkgeld abgegeben/ }));
    await user.click(screen.getByRole('button', { name: 'Löschen' }));
    expect(await deductions.findByText('Keine Abzüge.')).toBeInTheDocument();
  });

  it('fragt bei einer Sammelbuchung nach und löscht sie dann an allen Tagen', async () => {
    const user = userEvent.setup();
    const { days } = await openFest();
    const shares = () => days.queryAllByRole('link', { name: /Anteil mehrerer Tage/ });
    expect(shares()).toHaveLength(3);
    const [first] = shares();
    if (!first) throw new Error('Anteil fehlt');

    swipe(first);
    await user.click(screen.getByRole('button', { name: 'Löschen' }));
    const dialog = screen.getByRole('dialog', { name: 'Sammelbuchung löschen?' });
    expect(dialog).toHaveTextContent('verschwindet sie an allen 3 Tagen');
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(shares()).toHaveLength(3);

    swipe(first);
    await user.click(screen.getByRole('button', { name: 'Löschen' }));
    await user.click(screen.getByRole('button', { name: 'An allen Tagen löschen' }));
    await waitFor(() => {
      expect(shares()).toHaveLength(0);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Sammelbuchung für 3 Tage gelöscht');
    await user.click(screen.getByRole('button', { name: 'Rückgängig' }));
    await waitFor(() => {
      expect(shares()).toHaveLength(3);
    });
  });

  it('öffnet nicht beim Scrollen, nach rechts, mit der Maus oder bei der Summe eines Tages', async () => {
    const { days } = await openFest();
    const row = days.getByRole('link', { name: /^Fr\s11\.09\./ });
    swipe(row, { dx: -20, dy: 90 });
    swipe(row, { dx: 90 });
    swipe(row, { pointerType: 'mouse' });
    swipe(days.getByRole('link', { name: /^Sa\s12\.09\./ }));
    expect(deleteButton()).not.toBeInTheDocument();
  });

  it('hat nur eine Zeile offen; ein Tipp auf sie schließt, statt die Buchung zu öffnen', async () => {
    const user = userEvent.setup();
    const { days, router, path } = await openFest();
    const row = days.getByRole('link', { name: /^Fr\s11\.09\./ });
    swipe(row);
    swipe(days.getByRole('link', { name: /^Tagesverdienst.*155,00/ }));
    expect(screen.getAllByRole('button', { name: 'Löschen' })).toHaveLength(1);

    swipe(row);
    await user.click(row);
    expect(deleteButton()).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe(path);
    await user.click(row);
    expect(router.state.location.pathname).toContain('/buchungen/');
  });

  it('folgt dem Finger und federt nach, wenn der Knopf schon ganz zu sehen ist', async () => {
    const { days } = await openFest();
    const row = days.getByRole('link', { name: /^Fr\s11\.09\./ });
    const finger = { pointerId: 1, isPrimary: true, pointerType: 'touch', clientY: 300 };
    const shift = () => row.parentElement?.style.transform;
    fireEvent.pointerDown(row, { ...finger, clientX: 300 });
    fireEvent.pointerMove(row, { ...finger, clientX: 280 });
    fireEvent.pointerMove(row, { ...finger, clientX: 250 });
    // 10 px vergehen, bis klar ist, dass gewischt wird.
    expect(shift()).toBe('translateX(-40px)');
    fireEvent.pointerMove(row, { ...finger, clientX: 110 });
    // 180 px Weg: 80 px Knopf, vom Rest kommen 55 % an.
    expect(shift()).toBe('translateX(-135px)');
    fireEvent.pointerUp(row, { ...finger, clientX: 110 });
    expect(shift()).toBe('translateX(-80px)');
  });

  it('zeigt den Hinweis nur, bis auf diesem Gerät einmal gewischt wurde', async () => {
    const { days, router, path } = await openFest();
    expect(days.getByText(HINT)).toBeInTheDocument();
    swipe(days.getByRole('link', { name: /^Fr\s11\.09\./ }));
    expect(days.getByText(HINT)).toHaveAttribute('data-learned', 'true');

    await router.navigate('/feste');
    expect(await screen.findByRole('heading', { level: 1, name: 'Feste' })).toBeInTheDocument();
    await router.navigate(path);
    expect(await screen.findByRole('region', { name: 'Tage' })).toBeInTheDocument();
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });
});
