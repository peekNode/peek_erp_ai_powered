// jest.setup.js (root)

jest.setTimeout(30000);

// Force test environment (redundant if set in .env.test, but harmless)
process.env.NODE_ENV = 'test';

// Optional: if some tests need global sequelize cleanup
// (uncomment and adapt if you have global.__SEQUELIZE__)
// afterAll(async () => {
//   if (global.__SEQUELIZE__) {
//     await global.__SEQUELIZE__.close();
//   }
// });
