import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from './Button.tsx';
import { EmptyState } from './EmptyState.tsx';

describe('[FA-APP-05] EmptyState', () => {
  it('zeigt einen Satz und eine Aktion, ohne Hinweis', () => {
    const { container } = render(
      <EmptyState title="Noch keine Feste." action={<Button>Erstes Fest anlegen</Button>} />,
    );
    expect(screen.getByText('Noch keine Feste.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Erstes Fest anlegen' })).toBeInTheDocument();
    expect(container.querySelectorAll('p')).toHaveLength(1);
  });
});
