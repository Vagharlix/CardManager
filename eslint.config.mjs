// ESLint : trois règles seulement (noms non déclarés, liaisons inutilisées,
// redéclarations). En TypeScript, vue-tsc vérifie déjà les noms non déclarés
// (imports automatiques de Nuxt compris) : no-undef ne porte que sur le
// JavaScript. ESLint couvre aussi les tests, l'E2E et les scripts, que le
// typecheck ne voit pas.
import globals from 'globals'
import tseslint from 'typescript-eslint'
import vueParser from 'vue-eslint-parser'

const tsRules = {
  // mêmes exceptions que le typecheck : paramètre « _… », voisin d'un « ...reste »
  '@typescript-eslint/no-unused-vars': [
    'error',
    { caughtErrors: 'none', argsIgnorePattern: '^_', ignoreRestSiblings: true },
  ],
  '@typescript-eslint/no-redeclare': 'error',
}

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/.nuxt/**',
      '**/.output/**',
      '**/dist/**',
      'src-tauri/target/**',
      'src-tauri/gen/**',
      'src-tauri/plugins/*/android/**',
    ],
  },
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': [
        'error',
        { caughtErrors: 'none', argsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
      'no-redeclare': 'error',
    },
  },
  {
    files: ['**/*.ts'],
    languageOptions: { parser: tseslint.parser },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: tsRules,
  },
  {
    files: ['**/*.vue'],
    languageOptions: {
      parser: vueParser,
      parserOptions: { parser: tseslint.parser, sourceType: 'module' },
    },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: tsRules,
  },
]
