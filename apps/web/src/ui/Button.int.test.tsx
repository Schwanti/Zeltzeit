import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from './Button.tsx';

describe('Button', () => {
  it('ist standardmäßig ein normaler Button, kein Formular-Absenden', () => {
    render(<Button>Speichern</Button>);
    const button = screen.getByRole('button', { name: 'Speichern' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button.className).toContain('secondary');
  });

  it('kennt die Hauptaktion, volle Breite und eigene Klassen', () => {
    render(
      <Button variant="primary" fullWidth className="extra" disabled type="submit">
        Schicht eintragen
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Schicht eintragen' });
    expect(button).toHaveAttribute('type', 'submit');
    expect(button).toBeDisabled();
    expect(button.className).toMatch(/primary/);
    expect(button.className).toMatch(/fullWidth/);
    expect(button.className).toMatch(/extra/);
  });
});
