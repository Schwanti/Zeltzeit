import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TextField } from './Field.tsx';

describe('[NFA-BED-05] Textfeld', () => {
  it('schaltet die Rechtschreibprüfung bei E-Mail-Adressen ab', () => {
    render(<TextField label="E-Mail" type="email" value="" onChange={() => undefined} />);
    expect(screen.getByLabelText('E-Mail')).toHaveAttribute('spellcheck', 'false');
  });

  it('lässt sie bei normalem Text an', () => {
    render(<TextField label="Notiz" value="" onChange={() => undefined} />);
    expect(screen.getByLabelText('Notiz')).not.toHaveAttribute('spellcheck');
  });
});
