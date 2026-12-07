import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isoDate } from '@zeltzeit/core';
import { IN_MEMORY_OWNER_ID, euro } from '@zeltzeit/core/testing';
import { describe, expect, it } from 'vitest';
import { renderApp, setupApp } from '../../test/renderApp.tsx';

const SAT = isoDate('2026-09-12');
const SUN = isoDate('2026-09-13');

async function prepare() {
  const app = setupApp();
  const fest = await app.useCases.createFest({
    name: 'Volksfest Musterstadt',
    kind: 'folk_festival',
  });
  const sat = await app.useCases.addDayEntry({ festId: fest.id, date: SAT, amount: euro(333) });
  return { app, fest, sat };
}

describe('[FA-SCH-08] Tag bearbeiten', () => {
  it('öffnet den Tag aus dem Fest-Detail', async () => {
    const user = userEvent.setup();
    const { app, fest, sat } = await prepare();
    const { router } = renderApp(`/feste/${fest.id}`, app);
    await user.click(await screen.findByRole('link', { name: /^Sa 12\.09\./ }));
    expect(router.state.location.pathname).toBe(`/feste/${fest.id}/tage/${sat.shift.id}`);
    expect(await screen.findByLabelText('Datum')).toHaveValue('2026-09-12');
  });

  it('[FA-SCH-04] [FA-SCH-06] speichert Uhrzeiten und Rollen als Tags und zeigt sie am Tag', async () => {
    const user = userEvent.setup();
    const { app, fest, sat } = await prepare();
    const { router } = renderApp(`/feste/${fest.id}/tage/${sat.shift.id}`, app);

    expect(await screen.findByTestId('tag-values')).toHaveTextContent('Keine');
    await user.type(screen.getByLabelText('Von'), '18:00');
    await user.type(screen.getByLabelText('Bis'), '01:30');
    // Über Mitternacht: 7,5 Stunden, gezeigt noch vor dem Speichern.
    expect(screen.getByTestId('shift-duration')).toHaveTextContent('7,5 Std.');

    // Ohne eigene Tags gibt es übliche Vorschläge; neue Tags tippt man ein.
    await user.click(screen.getByRole('button', { name: /^Rollen/ }));
    const sheet = within(screen.getByRole('dialog', { name: 'Rollen' }));
    expect(sheet.getAllByRole('checkbox').map((box) => box.parentElement?.textContent)).toEqual([
      'Bedienung',
      'Abräumer',
      'Schänke',
    ]);
    await user.click(sheet.getByRole('checkbox', { name: 'Abräumer' }));
    await user.type(sheet.getByLabelText('Neue Rolle'), 'Mittelschicht{Enter}');
    expect(sheet.getByRole('checkbox', { name: 'Mittelschicht' })).toBeChecked();
    await user.type(sheet.getByLabelText('Neue Rolle'), 'abräumer');
    await user.click(sheet.getByRole('button', { name: 'Hinzufügen' }));
    await user.click(sheet.getByRole('button', { name: 'Fertig' }));
    expect(screen.getByTestId('tag-values')).toHaveTextContent('AbräumerMittelschicht');

    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    const days = within(await screen.findByRole('region', { name: 'Tage' }));
    expect(router.state.location.pathname).toBe(`/feste/${fest.id}`);
    expect(days.getByText('18:00–01:30 · Abräumer · Mittelschicht')).toBeInTheDocument();
    expect(screen.getByText('7,5 h')).toBeInTheDocument();
    expect(screen.getByText('Ø Brutto/Stunde').nextElementSibling).toHaveTextContent('44,40');
    expect(await app.shifts.get(IN_MEMORY_OWNER_ID, sat.shift.id)).toMatchObject({
      start: '18:00',
      end: '01:30',
      tags: ['Abräumer', 'Mittelschicht'],
    });
  });

  it('[FA-SCH-06] schlägt eigene Tags vor und entfernt abgewählte', async () => {
    const user = userEvent.setup();
    const { app, fest, sat } = await prepare();
    const sun = await app.useCases.addDayEntry({ festId: fest.id, date: SUN, amount: euro(111) });
    await app.useCases.updateShift(sun.shift.id, { tags: ['Garderobe', 'Spätschicht'] });
    await app.useCases.updateShift(sat.shift.id, { tags: ['Garderobe'] });
    renderApp(`/feste/${fest.id}/tage/${sat.shift.id}`, app);

    await user.click(await screen.findByRole('button', { name: /^Rollen/ }));
    const sheet = within(screen.getByRole('dialog', { name: 'Rollen' }));
    // Eigene Tags statt der üblichen Vorschläge, die häufigsten zuerst.
    expect(sheet.getAllByRole('checkbox').map((box) => box.parentElement?.textContent)).toEqual([
      'Garderobe',
      'Spätschicht',
    ]);
    expect(sheet.getByRole('checkbox', { name: 'Garderobe' })).toBeChecked();
    await user.click(sheet.getByRole('checkbox', { name: 'Garderobe' }));
    await user.click(sheet.getByRole('button', { name: 'Fertig' }));
    expect(screen.getByTestId('tag-values')).toHaveTextContent('Keine');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await screen.findByRole('region', { name: 'Tage' });
    expect((await app.shifts.get(IN_MEMORY_OWNER_ID, sat.shift.id))?.tags).toEqual([]);
  });

  it('zeigt die Buchungen des Tages und trägt für genau diesen Tag ein', async () => {
    const user = userEvent.setup();
    const { app, fest, sat } = await prepare();
    await app.useCases.addDayEntry({
      festId: fest.id,
      date: SAT,
      category: 'tip_out',
      amount: euro(11),
      note: 'Küche',
    });
    const { router } = renderApp(`/feste/${fest.id}/tage/${sat.shift.id}`, app);

    expect(await screen.findByRole('heading', { level: 2, name: 'Sa 12.09.' })).toBeInTheDocument();
    expect(await screen.findByTestId('day-income')).toHaveTextContent(/^333,00/);
    const entries = within(screen.getByRole('region', { name: 'Buchungen' }));
    expect(entries.getByRole('link', { name: /Tagesverdienst/ })).toHaveAttribute(
      'href',
      `/feste/${fest.id}/buchungen/${sat.entry.id}`,
    );
    expect(entries.getByRole('link', { name: /Trinkgeld abgegeben.*Küche/ })).toHaveTextContent(
      /−11,00/,
    );
    expect(entries.getByRole('link', { name: 'Ausgabe' })).toHaveAttribute(
      'href',
      `/feste/${fest.id}/eintragen?tag=2026-09-12&art=ausgabe`,
    );

    // „+ Einnahme“ öffnet das Eintragen mit diesem Tag vorgewählt.
    await user.click(entries.getByRole('link', { name: 'Einnahme' }));
    expect(router.state.location.search).toBe('?tag=2026-09-12');
    expect(await screen.findByRole('radio', { name: 'Andere Tage' })).toBeChecked();
    expect(screen.getByLabelText('Anderes Datum', { selector: 'input[type="date"]' })).toHaveValue(
      '2026-09-12',
    );
  });

  it('[FA-SCH-04] verlangt Beginn und Ende zusammen', async () => {
    const user = userEvent.setup();
    const { app, fest, sat } = await prepare();
    renderApp(`/feste/${fest.id}/tage/${sat.shift.id}`, app);
    await user.type(await screen.findByLabelText('Von'), '18:00');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Gib Beginn und Ende an');
    await user.type(screen.getByLabelText('Bis'), '18:00');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent('nicht gleich');
  });

  it('[FA-SCH-07] markiert einen Tag als ausgefallen, er zählt nicht als Arbeitstag', async () => {
    const user = userEvent.setup();
    const { app, fest, sat } = await prepare();
    await app.useCases.addDayEntry({ festId: fest.id, date: SUN, amount: euro(111) });
    renderApp(`/feste/${fest.id}/tage/${sat.shift.id}`, app);

    await user.click(await screen.findByRole('switch', { name: 'Ausgefallen' }));
    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    const days = within(await screen.findByRole('region', { name: 'Tage' }));
    expect(days.getByText('Ausgefallen')).toBeInTheDocument();
    expect(screen.getByText('Arbeitstage').nextElementSibling).toHaveTextContent('1');
  });

  it('meldet ein Datum, an dem es schon einen Tag gibt', async () => {
    const user = userEvent.setup();
    const { app, fest, sat } = await prepare();
    await app.useCases.addDayEntry({ festId: fest.id, date: SUN, amount: euro(111) });
    renderApp(`/feste/${fest.id}/tage/${sat.shift.id}`, app);

    const date = await screen.findByLabelText('Datum');
    await user.clear(date);
    await user.type(date, '2026-09-13');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('schon einen Tag');
    expect(date).toHaveAttribute('aria-invalid', 'true');
  });

  it('löscht einen Tag nach Rückfrage und verteilt Sammelbuchungen neu', async () => {
    const user = userEvent.setup();
    const { app, fest, sat } = await prepare();
    await app.useCases.addMultiDayEntry({ festId: fest.id, dates: [SAT, SUN], amount: euro(232) });
    const { router } = renderApp(`/feste/${fest.id}/tage/${sat.shift.id}`, app);

    await user.click(await screen.findByRole('button', { name: 'Tag löschen' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(
      dialog.getByText(/Sa 12\.09\. wird mit 1 Buchung gelöscht\. Ein Betrag/),
    ).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Tag löschen' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Tag gelöscht');
    expect(router.state.location.pathname).toBe(`/feste/${fest.id}`);
    const details = await app.useCases.getFestDetails(fest.id);
    expect(details.days.map((d) => [d.date, d.income])).toEqual([[SUN, euro(232)]]);
  });

  it('zeigt einen Hinweis, wenn es den Tag nicht gibt', async () => {
    const { app, fest } = await prepare();
    renderApp(`/feste/${fest.id}/tage/01900000-0000-7000-8000-00000000dead`, app);
    expect(await screen.findByText('Diesen Tag gibt es nicht mehr.')).toBeInTheDocument();
  });
});
