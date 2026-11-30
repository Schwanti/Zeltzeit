// Gemeinsames Setup für Unit-Tests von @zeltzeit/core.
import fc from 'fast-check';

// Eigenschaftsbasierte Tests sind reproduzierbar: fester Seed (TESTKONZEPT.md, Abschnitt 4.3).
// Schlägt ein Test fehl, nennt fast-check den Seed und den kleinsten Gegenbeispiel-Wert.
fc.configureGlobal({ seed: 20_261_130, numRuns: 200 });
