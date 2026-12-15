// eslint.config.cjs
module.exports = [
  {
    files: ['**/*.{js,ts}'],
    ignores: ['node_modules/**', 'coverage/**'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      semi: ['error', 'always'],
    },
  },

  // 🔹 Disable unused vars in Sequelize migrations
  {
    files: ['**/migrations/**/*.js'],
    rules: {
      'no-unused-vars': 'off',
    },
  },

  // 🔹 Disable unused vars in test files
  {
    files: ['**/__tests__/**/*.js', '**/*.test.js'],
    rules: {
      'no-unused-vars': 'off',
    },
  },
];
