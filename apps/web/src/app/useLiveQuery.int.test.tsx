import { render, screen } from '@testing-library/react';
import type { UseCases } from '@zeltzeit/core';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { setupApp } from '../test/renderApp.tsx';
import { UseCasesProvider } from './UseCasesContext.tsx';
import { useLiveQuery } from './useLiveQuery.ts';

function Probe({ load }: { readonly load: (uc: UseCases) => Promise<string> }) {
  const query = useLiveQuery(load);
  return <p>{query.status === 'ready' ? query.data : query.status}</p>;
}

function CachedProbe({ load }: { readonly load: (uc: UseCases) => Promise<string> }) {
  const query = useLiveQuery(load, '', { cacheAs: 'probe', alsoAs: () => 'probe:alias' });
  return <p>{query.status === 'ready' ? query.data : query.status}</p>;
}

function AliasProbe({ load }: { readonly load: (uc: UseCases) => Promise<string> }) {
  const query = useLiveQuery(load, '', { cacheAs: 'probe:alias' });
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

  describe('[NFA-BED-09] zuletzt geladene Daten', () => {
    const show = (useCases: UseCases, probe: ReactNode) =>
      render(<UseCasesProvider useCases={useCases}>{probe}</UseCasesProvider>);

    it('stehen beim nächsten Öffnen sofort da und werden dann aktualisiert', async () => {
      const { useCases } = setupApp();
      const first = show(useCases, <CachedProbe load={() => Promise.resolve('alt')} />);
      await screen.findByText('alt');
      first.unmount();

      show(useCases, <CachedProbe load={() => Promise.resolve('neu')} />);
      expect(screen.getByText('alt')).toBeInTheDocument();
      expect(await screen.findByText('neu')).toBeInTheDocument();
    });

    it('gelten auch unter dem zweiten Namen', async () => {
      const { useCases } = setupApp();
      const first = show(useCases, <CachedProbe load={() => Promise.resolve('alt')} />);
      await screen.findByText('alt');
      first.unmount();

      show(useCases, <AliasProbe load={() => new Promise(() => undefined)} />);
      expect(screen.getByText('alt')).toBeInTheDocument();
    });

    it('bleiben beim Konto: andere Use Cases sehen sie nicht', async () => {
      const first = show(setupApp().useCases, <CachedProbe load={() => Promise.resolve('alt')} />);
      await screen.findByText('alt');
      first.unmount();

      show(setupApp().useCases, <CachedProbe load={() => new Promise(() => undefined)} />);
      expect(screen.getByText('loading')).toBeInTheDocument();
    });

    it('werden nach einem Fehler vergessen', async () => {
      const { useCases } = setupApp();
      const first = show(useCases, <CachedProbe load={() => Promise.resolve('alt')} />);
      await screen.findByText('alt');
      first.unmount();
      const second = show(useCases, <CachedProbe load={() => Promise.reject(new Error('weg'))} />);
      expect(await screen.findByText('error')).toBeInTheDocument();
      second.unmount();

      show(useCases, <CachedProbe load={() => new Promise(() => undefined)} />);
      expect(screen.getByText('loading')).toBeInTheDocument();
    });

    it('gibt es ohne Namen nicht, damit Formulare nie mit alten Werten starten', async () => {
      const { useCases } = setupApp();
      const first = show(useCases, <Probe load={() => Promise.resolve('alt')} />);
      await screen.findByText('alt');
      first.unmount();

      show(useCases, <Probe load={() => new Promise(() => undefined)} />);
      expect(screen.getByText('loading')).toBeInTheDocument();
    });
  });
});
