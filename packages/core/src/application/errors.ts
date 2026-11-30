/** Fachliche Fehler der Use Cases. Die Oberfläche übersetzt sie in verständliche Meldungen. */
import type { Id } from '../domain/model.ts';

export class NotFoundError extends Error {
  constructor(
    readonly entity: string,
    readonly id: Id,
  ) {
    super(`${entity} ${id} nicht gefunden`);
    this.name = 'NotFoundError';
  }
}

export interface ValidationIssue {
  /** Feld, z. B. `name` oder `amount`. Leer bei Prüfungen über mehrere Felder. */
  readonly path: string;
  readonly message: string;
}

export class ValidationError extends Error {
  constructor(readonly issues: readonly ValidationIssue[]) {
    super(
      `Ungültige Eingabe: ${issues.map((i) => `${i.path || '(gesamt)'}: ${i.message}`).join('; ')}`,
    );
    this.name = 'ValidationError';
  }
}
