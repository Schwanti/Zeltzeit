import { act, screen, within } from '@testing-library/react';
import { isoDate } from '@zeltzeit/core';
import { euro } from '@zeltzeit/core/testing';
import { describe, expect, it } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

describe('Heute', () => {
  it('[FA-APP-05] zeigt ohne Fest eine schmale Zeile „Neues Fest anlegen“', async () => {
    renderApp('/');
    expect(await screen.findByText('Gerade läuft kein Fest.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Neues Fest anlegen/ })).toHaveAttribute(
      'href',
      '/feste/neu',
    );
    expect(screen.queryByRole('link', { name: 'Einnahme' })).not.toBeInTheDocument();
  });

  it('[FA-APP-05] bietet ohne laufendes Fest das letzte Fest an', async () => {
    const app = setupApp();
    const fest = await app.useCases.createFest({
      name: 'Kellerfest Beispielhausen',
      kind: 'folk_festival',
    });
    await app.useCases.addDayEntry({ festId: fest.id, amount: euro(222) });
    await app.useCases.changeFestStatus(fest.id, { type: 'end', expectsBackPayment: false });
    renderApp('/', app);
    const last = await screen.findByRole('link', { name: /Zuletzt.*Kellerfest Beispielhausen/ });
    expect(last).toHaveAttribute('href', `/feste/${fest.id}`);
    expect(last).toHaveTextContent('222,00');
  });

  it('[FA-AUS-01] zeigt Zwischenstand und letzte Tage des laufenden Festes', async () => {
    const app = setupApp();
    const fest = await app.useCases.createFest({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
    });
    const add = (date: string, amount: number, extra: object = {}) =>
      app.useCases.addDayEntry({
        festId: fest.id,
        date: isoDate(date),
        amount: euro(amount),
        ...extra,
      });
    await add('2026-09-11', 350);
    await add('2026-09-12', 560);
    await add('2026-09-12', 20, { category: 'tip_out' });
    await add('2026-09-13', 360, { certainty: 'estimated' });
    await add('2026-09-14', 255);

    renderApp('/', app);

    expect(
      await screen.findByRole('heading', { name: 'Volksfest Musterstadt' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Läuft seit Fr 11.09.')).toBeInTheDocument();
    expect(screen.getByTestId('workdays')).toHaveTextContent('4');
    expect(screen.getByTestId('gross')).toHaveTextContent(/^≈ 1\.525,00\s€$/);
    // Nur in der Festkarte suchen: „Dein Jahr“ lädt daneben und zeigt ähnliche Texte.
    const card = within(screen.getByRole('region', { name: 'Laufendes Fest' }));
    expect(card.getByText('enthält Schätzungen')).toBeInTheDocument();
    expect(card.getByText('Ø Brutto/Tag').nextSibling).toHaveTextContent(/381,25/);
    expect(card.getByText('Netto').nextSibling).toHaveTextContent(/1\.505,00/);
    expect(screen.getByRole('link', { name: 'Details zu Volksfest Musterstadt' })).toHaveAttribute(
      'href',
      `/feste/${fest.id}`,
    );

    // Heute (Fr 11.09.) ist eingetragen, deshalb keine Zeile „noch nichts eingetragen“.
    const recent = within(screen.getByRole('region', { name: 'Tage dieses Festes' }));
    expect(recent.getAllByRole('listitem').map((li) => li.textContent.replace(/\s/g, ' '))).toEqual(
      ['Mo 14.09.255,00 €', 'So 13.09.geschätzt≈ 360,00 €', 'Sa 12.09.560,00 €'],
    );
  });

  it('zeigt ein neues Fest ohne Tage', async () => {
    const app = setupApp();
    await app.useCases.createFest({ name: 'Hochzeit Familie Muster', kind: 'wedding' });
    renderApp('/', app);
    const open = await screen.findByRole('link', {
      name: /Fr\s11\.09\. · heute.*noch nichts eingetragen/,
    });
    expect(open).toHaveAttribute('href', expect.stringMatching(/\/eintragen$/));
    expect(screen.getByTestId('workdays')).toHaveTextContent('0');
    expect(screen.getByText('Ø Brutto/Tag').nextSibling).toHaveTextContent('–');
  });

  it('[FA-FEST-09] wechselt mit einem Tap zwischen laufenden Festen', async () => {
    const app = setupApp();
    await app.useCases.createFest({ name: 'Fest A', kind: 'folk_festival' });
    app.clock.advance(1000);
    await app.useCases.createFest({ name: 'Fest B', kind: 'folk_festival' });

    const { router } = renderApp('/', app);
    expect(await screen.findByRole('heading', { name: 'Fest B' })).toBeInTheDocument();
    const others = within(screen.getByRole('region', { name: 'Weitere laufende Feste' }));

    await act(async () => {
      others.getByRole('link', { name: 'Fest A' }).click();
      await Promise.resolve();
    });
    expect(await screen.findByRole('heading', { name: 'Fest A' })).toBeInTheDocument();
    expect(router.state.location.search).toMatch(/^\?fest=/);
  });

  it('[FA-ABR-04] weist auf Feste mit offener Nachzahlung hin', async () => {
    const app = setupApp();
    for (const name of ['Fest A', 'Fest B']) {
      const fest = await app.useCases.createFest({ name, kind: 'folk_festival' });
      await app.useCases.changeFestStatus(fest.id, { type: 'end', expectsBackPayment: true });
    }
    renderApp('/', app);
    const block = within(
      await screen.findByRole('list', { name: '2 Feste warten auf die Nachzahlung' }),
    );
    expect(block.getByRole('link', { name: 'Fest A' })).toBeInTheDocument();
    expect(block.getByRole('link', { name: 'Fest B' })).toBeInTheDocument();
  });

  it('[NFA-ERW-05] aktualisiert sich, wenn sich Daten ändern', async () => {
    const app = setupApp();
    const fest = await app.useCases.createFest({ name: 'Fest', kind: 'folk_festival' });
    renderApp('/', app);
    expect(await screen.findByTestId('gross')).toHaveTextContent(/^0,00/);

    await act(() => app.useCases.addDayEntry({ festId: fest.id, amount: euro(480) }));
    expect(
      await screen.findByText(/^480,00/, { selector: '[data-testid="gross"]' }),
    ).toBeInTheDocument();
  });
});
