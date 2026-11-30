import { describe, expect, it } from 'vitest';
import type { Id } from '../domain/model.ts';
import { NotFoundError, ValidationError } from './errors.ts';

describe('Fehler der Use Cases', () => {
  it('ValidationError nennt Feld oder „(gesamt)“', () => {
    const error = new ValidationError([
      { path: 'name', message: 'Pflichtfeld' },
      { path: '', message: 'Beginn und Ende passen nicht' },
    ]);
    expect(error.message).toBe(
      'Ungültige Eingabe: name: Pflichtfeld; (gesamt): Beginn und Ende passen nicht',
    );
    expect(error.name).toBe('ValidationError');
  });

  it('NotFoundError nennt Art und ID', () => {
    const error = new NotFoundError('Fest', 'abc' as Id);
    expect(error.message).toBe('Fest abc nicht gefunden');
    expect(error.name).toBe('NotFoundError');
  });
});
