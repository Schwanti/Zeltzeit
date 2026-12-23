/** Konto löschen in den Einstellungen (FA-KON-07). Konto und Daten sind erfunden. */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createSync, createUseCases, type AuthUser } from '@zeltzeit/core';
import {
  InMemorySyncStateStore,
  MemoryAuth,
  MemoryRemote,
  createInMemoryAdapters,
} from '@zeltzeit/core/testing';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AuthGate } from '../../app/AuthGate.tsx';
import { routes } from '../../app/routes.tsx';
import { renderApp } from '../../test/renderApp.tsx';

async function setup() {
  const auth = new MemoryAuth();
  const account = auth.addAccount('muster@example.com', 'ein-langes-passwort');
  const adapters = createInMemoryAdapters(account.id);
  const server = new MemoryRemote();
  const syncState = new InMemorySyncStateStore();
  const makeUseCases = (user: AuthUser) =>
    createUseCases({ ...adapters, currentUser: { id: () => user.id } });
  const syncFor = (user: AuthUser) =>
    createSync({
      ...adapters,
      remote: server.as(user.id),
      syncState,
      currentUser: { id: () => user.id },
    });
  await makeUseCases(account).createFest({ name: 'Volksfest Musterstadt', kind: 'folk_festival' });
  auth.signInAs(account);
  const router = createMemoryRouter(routes, { initialEntries: ['/einstellungen'] });
  render(
    <AuthGate auth={auth} createUseCases={makeUseCases} createSync={syncFor} legacyOwnerId={null}>
      <RouterProvider router={router} />
    </AuthGate>,
  );
  return { auth, account, adapters };
}

async function confirmDeletion(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Konto löschen' }));
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText(/muster@example\.com/)).toBeInTheDocument();
  const confirm = dialog.getByRole('button', { name: 'Konto endgültig löschen' });
  expect(confirm).toBeDisabled();
  await user.type(dialog.getByLabelText('Bestätigung'), 'LÖSCHEN');
  await user.click(confirm);
}

describe('[FA-KON-07] Konto löschen', () => {
  it('löscht nach Eingabe von „LÖSCHEN“ und zeigt die Anmeldeseite mit Bestätigung', async () => {
    const user = userEvent.setup();
    const { account, adapters } = await setup();
    await confirmDeletion(user);

    expect(
      await screen.findByText('Dein Konto und alle Daten darin sind gelöscht.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByText(/noch nicht hochgeladen/)).not.toBeInTheDocument();
    expect(await adapters.fests.listAll(account.id)).toEqual([]);
  });

  it.each([
    ['network', 'braucht die App Internet'],
    ['unknown', 'Das Konto wurde nicht gelöscht'],
  ] as const)('bleibt bei Fehler „%s“ angemeldet und sagt es', async (code, text) => {
    const user = userEvent.setup();
    const { auth, account, adapters } = await setup();
    auth.failNext(code);
    await confirmDeletion(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByRole('button', { name: 'Konto löschen' })).toBeEnabled();
    expect(await adapters.fests.listAll(account.id)).toHaveLength(1);
  });

  it('bricht ab, ohne etwas zu löschen', async () => {
    const user = userEvent.setup();
    const { auth, account } = await setup();
    await user.click(await screen.findByRole('button', { name: 'Konto löschen' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abbrechen' }));
    expect((await auth.state()).user).toEqual(account);
  });

  it('fehlt im lokalen Modus ohne Server', async () => {
    renderApp('/einstellungen');
    await screen.findByRole('button', { name: 'Alle Daten löschen' });
    expect(screen.queryByRole('button', { name: 'Konto löschen' })).not.toBeInTheDocument();
  });
});
