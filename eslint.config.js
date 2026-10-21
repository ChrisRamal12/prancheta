import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

const proibidosMotor = [
  { object: 'Math', property: 'random', message: 'Motor determinístico: use Rng.' },
  { object: 'Math', property: 'exp', message: 'Use dexp (core/math) — Math.exp varia entre engines.' },
  { object: 'Math', property: 'log', message: 'Use dlog (core/math).' },
  { object: 'Math', property: 'pow', message: 'Use dpow (core/math) ou multiplicação.' },
  { object: 'Math', property: 'sin', message: 'Funções trigonométricas não são determinísticas entre engines.' },
  { object: 'Math', property: 'cos', message: 'Funções trigonométricas não são determinísticas entre engines.' },
  { object: 'Math', property: 'tan', message: 'Funções trigonométricas não são determinísticas entre engines.' },
  { object: 'Math', property: 'atan2', message: 'Funções trigonométricas não são determinísticas entre engines.' },
  { object: 'Date', property: 'now', message: 'Motor determinístico: datas são inteiros do mundo.' },
];

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', 'coverage/**', 'playwright-report/**', 'test-results/**', 'apps/web/public/**', 'supabase/functions/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      'no-constant-condition': ['error', { checkLoops: false }],
    },
  },
  {
    files: ['packages/engine/src/**/*.ts'],
    rules: {
      'no-restricted-properties': ['error', ...proibidosMotor],
      'no-restricted-syntax': [
        'error',
        { selector: "NewExpression[callee.name='Date']", message: 'Motor determinístico: não use Date.' },
        { selector: "CallExpression[callee.property.name='toLocaleString']", message: 'Intl varia entre ambientes; use fmtInt/fmtDinheiro.' },
      ],
    },
  },
);
