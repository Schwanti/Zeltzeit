import { render, screen } from '@testing-library/react';
import type { UseCases } from '@zeltzeit/core';
import { describe, expect, it, vi } from 'vitest';
import { setupApp } from '../test/renderApp.tsx';
import { UseCasesProvider } from './UseCasesContext.tsx';
import { useLiveQuery } from './useLiveQuery.ts';

function Probe({ load }: { readonly load: (uc: UseCases) => Promise<string> }) {
  const query = useLiveQuery(load);
  return <p>{query.status === 'ready' ? query.data : query.status}</p>;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useLiveQuery', () => {
  it('lädt Daten und meldet den Zustand', async () => {
    const { useCases } = setupApp();
    render(
      <UseCasesProvider useCases={useCases}>
        <Probe load={() => Promise.resolve('fertig')} />
      </UseCasesProvider>,
    );
    expect(screen.getByText('loading')).toBeInTheDocument();
    expect(await screen.findByText('fertig')).toBeInTheDocument();
  });

  it('ignoriert Ergebnisse und Fehler nach dem Verlassen des Bildschirms', async () => {
    const { useCases } = setupApp();
    const unsubscribe = vi.fn();
    vi.spyOn(useCases, 'subscribe').mockReturnValue(unsubscribe);
    const success = deferred<string>();
    const failure = deferred<string>();

    const first = render(
      <UseCasesProvider useCases={useCases}>
        <Probe load={() => success.promise} />
      </UseCasesProvider>,
    );
    first.unmount();
    success.resolve('zu spät');

    const second = render(
      <UseCasesProvider useCases={useCases}>
        <Probe load={() => failure.promise} />
      </UseCasesProvider>,
    );
    second.unmount();
    failure.reject(new Error('zu spät'));

    await Promise.resolve();
    expect(unsubscribe).toHaveBeenCalledTimes(2);
  });
});
