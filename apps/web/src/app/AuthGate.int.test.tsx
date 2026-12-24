/** Anmeldung vor der App (ADR 0011). Konten, Adressen und Daten sind erfunden. */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createUseCases, type AuthUser, type Id } from '@zeltzeit/core';
import { MemoryAuth, createInMemoryAdapters, euro } from '@zeltzeit/core/testing';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AuthGate } from './AuthGate.tsx';
import { routes } from './routes.tsx';

const LEGACY = '01900000-0000-7000-8000-00000000beef' as Id;
const EMAIL = 'muster@example.com';
const PASSWORD = 'ein-langes-passwort';

function setup({ legacy = true }: { legacy?: boolean } = {}) {
  const adapters = createInMemoryAdapters(LEGACY);
  const auth = new MemoryAuth();
  const account = auth.addAccount(EMAIL, PASSWORD);
  const useCasesFor = (user: AuthUser) =>
    createUseCases({ ...adapters, currentUser: { id: () => user.id } });
  const legacyUseCases = createUseCases(adapters);
  const view = () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/'] });
    render(
      <AuthGate auth={auth} createUseCases={useCasesFor} legacyOwnerId={legacy ? LEGACY : null}>
        <RouterProvider router={router} />
      </AuthGate>,
    );
    return router;
  };
  return { adapters, auth, account, legacyUseCases, useCasesFor, view };
}

describe('[FA-KON-01] Anmeldeseite', () => {
  it('zeigt ohne Sitzung nur die Anmeldung, mit Google und E-Mail', async () => {
    const user = userEvent.setup();
    const { auth, view } = setup();
    view();
    expect(await screen.findByRole('heading', { name: 'Zeltzeit' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mit Google anmelden' }));
    expect(auth.googleSignIns).toHaveLength(1);
  });

  it('meldet mit E-Mail und Passwort an und zeigt danach die App', async () => {
    const user = userEvent.setup();
    const { view } = setup({ legacy: false });
    view();
    await user.click(await screen.findByRole('button', { name: 'Anmelden' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Gib E-Mail und Passwort ein.');

    await user.type(screen.getByLabelText('E-Mail'), EMAIL);
    await user.type(screen.getByLabelText('Passwort'), 'falsch');
    await user.click(screen.getByRole('button', { name: 'Anmelden' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'E-Mail oder Passwort stimmt nicht.',
    );

    await user.clear(screen.getByLabelText('Passwort'));
    await user.type(screen.getByLabelText('Passwort'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Anmelden' }));
    expect(await screen.findByText('Gerade läuft kein Fest.')).toBeInTheDocument();
  });

  it('zeigt Fehler der Google-Anmeldung, z. B. ohne Netz', async () => {
    const user = userEvent.setup();
    const { auth, view } = setup();
    view();
    auth.failNext('network');
    await user.click(await screen.findByRole('button', { name: 'Mit Google anmelden' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Keine Verbindung');
  });

  it('zeigt einen Fehler vom Rücksprung der Google-Anmeldung', async () => {
    const { auth, view } = setup();
    auth.redirectErrorCode = 'provider_failed';
    view();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Die Anmeldung mit Google hat nicht geklappt',
    );
  });

  it('zeigt einen abgelaufenen Link aus einer E-Mail', async () => {
    const { auth, view } = setup();
    auth.redirectErrorCode = 'link_expired';
    view();
    expect(await screen.findByRole('alert')).toHaveTextContent('Der Link ist abgelaufen');
  });

  it('meldet unbekannte Fehler verständlich', async () => {
    const user = userEvent.setup();
    const { auth, view } = setup();
    view();
    auth.signInWithGoogle = () => Promise.reject(new Error('kaputt'));
    await user.click(await screen.findByRole('button', { name: 'Mit Google anmelden' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Das hat nicht geklappt.');
  });
});

describe('[FA-KON-05] [FA-KON-09] Registrieren', () => {
  it('ist nur sichtbar, solange neue Konten erlaubt sind', async () => {
    const { auth, view } = setup();
    auth.signup = 'closed';
    view();
    await screen.findByRole('button', { name: 'Passwort vergessen?' });
    expect(screen.queryByRole('button', { name: 'Neues Konto anlegen' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Noch kein Konto/)).not.toBeInTheDocument();
  });

  it('verweist ohne eigenen E-Mail-Dienst für neue Konten nur auf Google', async () => {
    const { auth, view } = setup();
    auth.signup = 'google';
    view();
    expect(await screen.findByText(/Noch kein Konto\? .* mit Google/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Neues Konto anlegen' })).not.toBeInTheDocument();
    // Bestehende Konten mit Passwort melden sich weiter an.
    expect(screen.getByRole('button', { name: 'Anmelden' })).toBeInTheDocument();
  });

  it('legt ein Konto an und bittet um Bestätigung der E-Mail', async () => {
    const user = userEvent.setup();
    const { auth, view } = setup();
    view();
    await user.click(await screen.findByRole('button', { name: 'Neues Konto anlegen' }));
    expect(screen.getByRole('heading', { name: 'Neues Konto' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('E-Mail'), 'neu@example.com');
    await user.type(screen.getByLabelText('Passwort'), 'kurz');
    await user.click(screen.getByRole('button', { name: 'Konto anlegen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('mindestens 10 Zeichen');

    await user.clear(screen.getByLabelText('Passwort'));
    await user.type(screen.getByLabelText('Passwort'), 'lang-genug-1');
    await user.click(screen.getByRole('button', { name: 'Konto anlegen' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Bestätige deine E-Mail-Adresse');
    expect(screen.getByRole('button', { name: 'Anmelden' })).toBeInTheDocument();
    expect(auth.passwordOf('neu@example.com')).toBe('lang-genug-1');

    // Ohne Bestätigung keine Anmeldung.
    await user.type(screen.getByLabelText('Passwort'), 'lang-genug-1');
    await user.clear(screen.getByLabelText('E-Mail'));
    await user.type(screen.getByLabelText('E-Mail'), 'neu@example.com');
    await user.click(screen.getByRole('button', { name: 'Anmelden' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bestätige zuerst');
  });

  it('meldet direkt an, wenn Supabase keine Bestätigung verlangt', async () => {
    const user = userEvent.setup();
    const { auth, view } = setup({ legacy: false });
    auth.confirmEmail = false;
    view();
    await user.click(await screen.findByRole('button', { name: 'Neues Konto anlegen' }));
    await user.type(screen.getByLabelText('E-Mail'), 'neu@example.com');
    await user.type(screen.getByLabelText('Passwort'), 'lang-genug-1');
    await user.click(screen.getByRole('button', { name: 'Konto anlegen' }));
    expect(await screen.findByText('Gerade läuft kein Fest.')).toBeInTheDocument();
  });
});

describe('[FA-KON-08] Passwort vergessen', () => {
  it('schickt einen Link und kehrt zur Anmeldung zurück', async () => {
    const user = userEvent.setup();
    const { auth, view } = setup();
    view();
    await user.click(await screen.findByRole('button', { name: 'Passwort vergessen?' }));
    expect(screen.queryByLabelText('Passwort')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Link schicken' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Gib deine E-Mail-Adresse ein.');
    await user.type(screen.getByLabelText('E-Mail'), EMAIL);
    await user.click(screen.getByRole('button', { name: 'Link schicken' }));
    expect(await screen.findByRole('status')).toHaveTextContent('ist ein Link unterwegs');
    expect(auth.resetRequests).toEqual([EMAIL]);

    await user.click(screen.getByRole('button', { name: 'Zurück zur Anmeldung' }));
    expect(screen.getByRole('button', { name: 'Mit Google anmelden' })).toBeInTheDocument();
  });

  it('setzt nach dem Link ein neues Passwort', async () => {
    const user = userEvent.setup();
    const { auth, account, view } = setup({ legacy: false });
    auth.signInAs(account, true);
    view();
    expect(
      await screen.findByRole('heading', { name: 'Neues Passwort setzen' }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('Neues Passwort'), 'kurz');
    await user.click(screen.getByRole('button', { name: 'Passwort speichern' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('zu schwach');

    await user.clear(screen.getByLabelText('Neues Passwort'));
    await user.type(screen.getByLabelText('Neues Passwort'), 'neues-langes-passwort');
    await user.click(screen.getByRole('button', { name: 'Passwort speichern' }));
    expect(await screen.findByText('Gerade läuft kein Fest.')).toBeInTheDocument();
    expect(auth.passwordOf(EMAIL)).toBe('neues-langes-passwort');
  });
});

describe('[FA-KON-06] Daten dieses Geräts übernehmen', () => {
  async function withLegacyData() {
    const app = setup();
    const fest = await app.legacyUseCases.createFest({
      name: 'Volksfest Musterstadt',
      kind: 'folk_festival',
    });
    await app.legacyUseCases.addDayEntry({ festId: fest.id, amount: euro(333) });
    app.auth.signInAs(app.account);
    return app;
  }

  it('fragt einmal nach und übernimmt die Daten ins Konto', async () => {
    const user = userEvent.setup();
    const { view, account, useCasesFor } = await withLegacyData();
    view();
    expect(
      await screen.findByRole('heading', { name: 'Daten dieses Geräts übernehmen?' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/1 Fest mit 1 Buchung/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'In mein Konto übernehmen' }));
    expect(await screen.findByTestId('gross')).toHaveTextContent(/333,00/);
    expect((await useCasesFor(account).getOverview()).fests).toHaveLength(1);
  });

  it('lässt die Daten auf Wunsch auf dem Gerät', async () => {
    const user = userEvent.setup();
    const { view, legacyUseCases } = await withLegacyData();
    view();
    await user.click(await screen.findByRole('button', { name: 'Nicht übernehmen' }));
    expect(await screen.findByText('Gerade läuft kein Fest.')).toBeInTheDocument();
    expect((await legacyUseCases.getOverview()).fests).toHaveLength(1);
  });
});

describe('[FA-KON-03] Abmelden', () => {
  it('zeigt das Konto in den Einstellungen und meldet ab', async () => {
    const user = userEvent.setup();
    const { auth, account, view } = setup({ legacy: false });
    auth.signInAs(account);
    const router = view();
    await router.navigate('/einstellungen');
    expect(await screen.findByText(`Angemeldet als ${EMAIL}`)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Abmelden' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Mit Google anmelden' })).toBeInTheDocument();
    });
  });

  it('zeigt im lokalen Modus ohne Konto nur einen Hinweis', async () => {
    const { auth, view } = setup({ legacy: false });
    auth.signInAs({ id: LEGACY, email: null });
    const router = view();
    await router.navigate('/einstellungen');
    expect(await screen.findByText(/Lokaler Modus ohne Konto/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abmelden' })).not.toBeInTheDocument();
  });
});
