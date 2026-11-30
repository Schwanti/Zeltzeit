import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App.tsx';
import { UseCasesProvider } from './app/UseCasesContext.tsx';
import { setupApp } from './test/renderApp.tsx';

describe('App', () => {
  it('startet mit Hash-Routing auf „Heute“ (ADR 0004)', async () => {
    render(
      <UseCasesProvider useCases={setupApp().useCases}>
        <App />
      </UseCasesProvider>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Heute' })).toBeInTheDocument();
    expect(await screen.findByText('Gerade läuft kein Fest.')).toBeInTheDocument();
  });
});
