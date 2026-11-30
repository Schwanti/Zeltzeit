import { render, renderHook, screen } from '@testing-library/react';
import { createUseCases } from '@zeltzeit/core';
import { createInMemoryAdapters } from '@zeltzeit/core/testing';
import { describe, expect, it } from 'vitest';
import { UseCasesProvider, useUseCases } from './UseCasesContext.tsx';

function Probe() {
  const useCases = useUseCases();
  return <p>{typeof useCases.createFest}</p>;
}

describe('UseCasesProvider', () => {
  it('stellt die Use Cases bereit', () => {
    const useCases = createUseCases(createInMemoryAdapters());
    render(
      <UseCasesProvider useCases={useCases}>
        <Probe />
      </UseCasesProvider>,
    );
    expect(screen.getByText('function')).toBeInTheDocument();
  });

  it('meldet einen fehlenden Provider deutlich', () => {
    expect(() => renderHook(() => useUseCases())).toThrow(/UseCasesProvider/);
  });
});
