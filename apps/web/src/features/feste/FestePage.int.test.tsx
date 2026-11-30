import { screen, within } from '@testing-library/react';
import { isoDate } from '@zeltzeit/core';
import { euro } from '@zeltzeit/core/testing';
import { describe, expect, it } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

describe('Fest-Liste', () => {
  it('zeigt ohne Feste einen leeren Zustand mit „Neues Fest“', async () => {
    renderApp('/feste');
    expect(await screen.findByText('Noch keine Feste.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Neues Fest' })).toHaveAttribute('href', '/feste/neu');
  });

  it('listet Feste mit Jahr, Status und Netto', async () => {
    const app = setupApp();
    const fest = await app.useCases.createFest({
      name: 'Kellerfest Beispielhausen',
      kind: 'cellar_festival',
    });
    await app.useCases.addDayEntry({
      festId: fest.id,
      date: isoDate('2025-07-18'),
      amount: euro(370),
    });
    await app.useCases.changeFestStatus(fest.id, { type: 'end', expectsBackPayment: false });

    renderApp('/feste', app);

    const row = await screen.findByRole('link', { name: /Kellerfest Beispielhausen/ });
    expect(within(row).getByText('2025 · Abgeschlossen')).toBeInTheDocument();
    expect(row).toHaveTextContent(/370,00/);
    expect(row).toHaveAttribute('href', `/feste/${fest.id}/bearbeiten`);
  });
});
