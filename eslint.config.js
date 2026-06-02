import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  // `server/` is a separate Node app (plain ESM, its own runtime) — not part of
  // the typed frontend project, so it's excluded from the typed lint here.
  { ignores: ['dist', 'node_modules', 'coverage', 'eslint.config.js', 'server'] },

  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,

  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  // Phaser's EventEmitter uses an explicit context argument: `emitter.on(evt,
  // this.handler, this)`. That binds `this` correctly, but unbound-method can't
  // see it and false-positives on the method reference. Disable it for scenes.
  {
    files: ['src/scenes/**/*.ts'],
    rules: {
      '@typescript-eslint/unbound-method': 'off',
    },
  },

  // ----------------------------------------------------------------------
  // CORE PURITY GUARD
  // The pure simulation in src/core must never import Phaser, touch the DOM,
  // read the wall clock, or use nondeterministic randomness. This rule is the
  // mechanical guarantee that the logic/rendering decoupling actually holds —
  // a human reviewer will eventually let a `Date.now()` slip; the linter won't.
  // Time enters core only via step(dtMs); randomness only via the injected rng.
  // ----------------------------------------------------------------------
  {
    files: ['src/core/**/*.ts'],
    ignores: ['src/core/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['phaser', 'phaser/*', '*/view/*', '*/scenes/*'],
              message: 'src/core must stay Phaser-free and view-free (headless, testable).',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'window', message: 'core must be headless.' },
        { name: 'document', message: 'core must be headless.' },
        { name: 'requestAnimationFrame', message: 'core must be headless.' },
        { name: 'performance', message: 'core must be deterministic (advance time via step).' },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Date',
          property: 'now',
          message: 'core must be deterministic — advance time via step(dtMs).',
        },
        {
          object: 'Math',
          property: 'random',
          message: 'core must be deterministic — use the injected rng.',
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date']",
          message: 'core must be deterministic — no Date construction.',
        },
      ],
    },
  },

  // Tests may use loose typing helpers where convenient.
  {
    files: ['**/*.test.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },

  prettier,
);
