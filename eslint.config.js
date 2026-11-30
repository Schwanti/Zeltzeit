// ESLint Flat Config für das ganze Monorepo (ADR 0006).
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default defineConfig(
  {
    ignores: ['**/dist/', '**/coverage/', '**/playwright-report/', '**/test-results/', 'private/'],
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
    },
  },

  // Konfigurationsdateien laufen in Node.
  {
    files: ['eslint.config.js', '**/vite.config.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // Werkzeug-Konfigurationen und E2E-Tests haben eigene tsconfigs mit Node-Typen.
    files: ['apps/web/vite.config.ts', 'apps/web/playwright.config.ts', 'apps/web/e2e/**/*.ts'],
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        projectService: false,
        project: ['apps/web/tsconfig.node.json'],
      },
    },
  },
  {
    files: ['vitest.config.ts'],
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

  // Formatierung übernimmt Prettier.
  prettier,
);
