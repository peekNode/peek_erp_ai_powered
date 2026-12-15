// apps/core-system/jest.config.js

module.exports = {
  displayName: 'core-system',
  testEnvironment: 'node',
  rootDir: __dirname, // keeps paths relative to this app
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],

  moduleFileExtensions: ['js', 'json', 'node'],
  testMatch: ['<rootDir>/src/**/*.test.js'],

  // Add this block to load .env files automatically during tests
  setupFiles: [
    'dotenv/config', // loads .env, .env.test, .env.local etc. from process.cwd() (root)
  ],

  // Optional: override coverage collection only for this project if needed
  // collectCoverageFrom: ['src/**/*.js', '!**/node_modules/**'],

  // Remove these — inherit from root
  // verbose: true,
  // collectCoverage: true,
  // coverageDirectory: '<rootDir>/coverage',
};
