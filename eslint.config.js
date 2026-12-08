// ESLint Flat Config für das ganze Monorepo (ADR 0006).
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

/*
 * Importgrenzen nach Ports und Adaptern (ADR 0009, NFA-ERW-01, NFA-WAR-02).
 * Abhängigkeiten zeigen immer nach innen:
 *   ui → features → Use Cases (@zeltzeit/core) → Ports ← Adapter
 *   domain kennt nichts außer sich selbst.
 * Achtung: Bei überlappenden Dateimustern gilt die zuletzt passende Regel vollständig,
 * deshalb enthalten die inneren Schichten die Verbote der äußeren mit.
 */
const restrict = (patterns) => ['error', { patterns }];

const NO_UI_OR_DB = {
  group: ['react', 'react/*', 'react-dom', 'react-dom/*', 'dexie', 'dexie/*', 'dexie-*'],
  message: '@zeltzeit/core bleibt frei von React und Datenbank (ADR 0009).',
};
const NO_APPS = {
  group: ['**/apps/**', '@zeltzeit/web', '@zeltzeit/web/*'],
  message: '@zeltzeit/core darf nichts aus apps/ importieren.',
};
const NO_NODE = {
  group: ['node:*', 'fs', 'fs/*', 'path', 'os', 'crypto', 'child_process'],
  message: '@zeltzeit/core läuft im Browser und in Node; keine Node-Module (NFA-ERW-07).',
};
const NO_TESTING = {
  group: ['**/testing', '**/testing/**'],
  message: 'Test-Hilfen (In-Memory-Adapter, Contract-Tests) nur in Tests verwenden.',
};
const DOMAIN_IS_INNERMOST = {
  group: ['**/application', '**/application/**', '**/ports', '**/ports/**'],
  message: 'Die Domäne ist die innerste Schicht und kennt weder Use Cases noch Ports.',
};
const ONLY_CORE_ENTRY = {
  group: ['@zeltzeit/core/*', '!@zeltzeit/core/testing'],
  message: 'Nur über den Einstiegspunkt @zeltzeit/core importieren.',
};
const NO_CORE_TESTING = {
  group: ['@zeltzeit/core/testing'],
  message: 'Test-Hilfen aus @zeltzeit/core/testing nur in Tests verwenden.',
};
const NO_ADAPTERS = {
  group: ['**/adapters', '**/adapters/**', 'dexie', 'dexie/*', 'dexie-*'],
  message:
    'Oberfläche greift nie direkt auf Adapter oder Datenbank zu, nur über Use Cases. Verdrahtung nur in main.tsx (Composition Root).',
};
const UI_BELOW_FEATURES = {
  group: ['**/features', '**/features/**'],
  message: 'ui/ enthält allgemeine Bausteine und kennt keine Features.',
};

export default defineConfig(
  {
    ignores: [
      '**/dist/',
      '**/coverage/',
      '**/playwright-report/',
      '**/test-results/',
      'private/',
      '.claude/',
    ],
  },

  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['eslint.config.js'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      eqeqeq: ['error', 'always'],
      // Widerspricht no-non-null-assertion (strict); Typ-Assertions bleiben erlaubt, `!` nicht.
      '@typescript-eslint/non-nullable-type-assertion-style': 'off',
    },
  },

  // Konfigurationsdateien laufen in Node.
  {
    files: ['eslint.config.js', '**/vite.config.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // Werkzeug-Konfigurationen und E2E-Tests haben eigene tsconfigs mit Node-Typen.
    files: [
      'apps/web/vite.config.ts',
      'apps/web/playwright.config.ts',
      'apps/web/playwright.sync.config.ts',
      'apps/web/e2e/**/*.ts',
      'apps/web/e2e-sync/**/*.ts',
      'apps/web/scripts/**/*.ts',
    ],
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        projectService: false,
        project: ['apps/web/tsconfig.node.json'],
      },
    },
  },
  {
    files: ['vitest.config.ts', 'supabase/**/*.ts'],
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        projectService: false,
        project: ['tsconfig.node.json'],
      },
    },
  },
  {
    // Plugins ohne Typdefinitionen: Typprüfung für die Konfigurationsdatei selbst abschalten.
    files: ['eslint.config.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },

  // Web-App: React-Hooks und Barrierefreiheit.
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.strict.rules,
    },
  },
  {
    // Alle Oberflächentexte kommen aus dem Sprachkatalog (NFA-ERW-10). Tests sind ausgenommen.
    files: ['apps/web/src/**/*.tsx'],
    ignores: ['apps/web/src/**/*.test.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'JSXText[value=/[^\\s]/]',
          message: "Texte gehören in den Sprachkatalog (src/i18n/de.ts), z. B. {t('nav.today')}.",
        },
        {
          selector:
            'JSXAttribute[name.name=/^(aria-label|aria-description|title|alt|placeholder)$/] > Literal',
          message: 'Beschriftungen gehören in den Sprachkatalog (src/i18n/de.ts).',
        },
      ],
    },
  },

  // Importgrenzen: @zeltzeit/core
  {
    files: ['packages/core/src/**/*.ts'],
    ignores: ['packages/core/src/**/*.test.ts', 'packages/core/src/testing/**'],
    rules: { 'no-restricted-imports': restrict([NO_UI_OR_DB, NO_APPS, NO_NODE, NO_TESTING]) },
  },
  {
    files: ['packages/core/src/domain/**/*.ts'],
    ignores: ['packages/core/src/**/*.test.ts'],
    rules: {
      'no-restricted-imports': restrict([
        NO_UI_OR_DB,
        NO_APPS,
        NO_NODE,
        NO_TESTING,
        DOMAIN_IS_INNERMOST,
      ]),
    },
  },
  {
    // Tests und Test-Hilfen im Core: weiterhin ohne React, Datenbank und apps/.
    files: ['packages/core/src/**/*.test.ts', 'packages/core/src/testing/**/*.ts'],
    rules: { 'no-restricted-imports': restrict([NO_UI_OR_DB, NO_APPS]) },
  },

  // Importgrenzen: apps/web
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    ignores: ['apps/web/src/main.tsx', 'apps/web/src/adapters/**'],
    rules: { 'no-restricted-imports': restrict([ONLY_CORE_ENTRY, NO_CORE_TESTING, NO_ADAPTERS]) },
  },
  {
    files: ['apps/web/src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restrict([
        ONLY_CORE_ENTRY,
        NO_CORE_TESTING,
        NO_ADAPTERS,
        UI_BELOW_FEATURES,
      ]),
    },
  },
  {
    files: ['apps/web/src/main.tsx', 'apps/web/src/adapters/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': restrict([ONLY_CORE_ENTRY, NO_CORE_TESTING]) },
  },
  {
    // Tests der Web-App dürfen die Test-Hilfen und Contract-Tests aus dem Core nutzen.
    files: ['apps/web/src/**/*.test.{ts,tsx}', 'apps/web/src/test/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': restrict([ONLY_CORE_ENTRY]) },
  },

  // Formatierung übernimmt Prettier.
  prettier,
);
