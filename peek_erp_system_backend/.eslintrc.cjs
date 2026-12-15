module.exports = {
  root: true,
  env: {
    node: true,
    es2023: true,
  },
  extends: ['eslint:recommended', 'plugin:prettier/recommended'],
  parserOptions: {
    ecmaVersion: 2023,
    sourceType: 'module',
  },
  rules: {
    'no-unused-vars': 'warn',
    semi: ['error', 'always'],
  },
};
