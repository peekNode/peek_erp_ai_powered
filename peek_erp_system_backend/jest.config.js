// jest.config.js (root)  ← replace entire file with this

module.exports = {
  // Run tests in parallel but limit concurrency to avoid SQLite locking issues
  maxWorkers: '50%',

  // Point to **directories**, not the jest.config.js files
  // Jest will automatically look for jest.config.js inside each folder
  projects: [
    '<rootDir>/apps/api-gateway',
    '<rootDir>/apps/core-business',
    '<rootDir>/apps/core-system',
    '<rootDir>/apps/notification',
  ],

  // Shared settings applied to ALL projects (merged)
  // These are safe to put here — no more "unknown option" warnings
  collectCoverage: true,
  coverageDirectory: '<rootDir>/coverage',
  coverageReporters: ['text', 'lcov', 'html'], // or whatever you prefer
  verbose: true, // optional — remove if too noisy

  // Optional: if you want one global setup that runs **once** for the whole run
  // globalSetup: '<rootDir>/jest.setup.js',
};
