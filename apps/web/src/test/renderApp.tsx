/** Startet die App mit In-Memory-Adaptern und Memory-Router für Integrationstests. */
import { render } from '@testing-library/react';
import { createUseCases } from '@zeltzeit/core';
import { createInMemoryAdapters } from '@zeltzeit/core/testing';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { routes } from '../app/routes.tsx';
import { UseCasesProvider } from '../app/UseCasesContext.tsx';

export function setupApp() {
  const adapters = createInMemoryAdapters();
  const useCases = createUseCases(adapters);
  return { ...adapters, useCases };
}

export function renderApp(
  path = '/',
  app: ReturnType<typeof setupApp> = setupApp(),
): ReturnType<typeof setupApp> & { router: ReturnType<typeof createMemoryRouter> } {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <UseCasesProvider useCases={app.useCases}>
      <RouterProvider router={router} />
    </UseCasesProvider>,
  );
  return { ...app, router };
}
