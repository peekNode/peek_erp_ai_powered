const { sequelize } = require('../config/database');

let transaction;

beforeEach(async () => {
  transaction = await sequelize.transaction();
  // Make all queries in this test use the transaction
  sequelize.options.transaction = transaction;
  // Some people prefer to pass transaction explicitly to every query instead
});

afterEach(async () => {
  if (transaction) {
    await transaction.rollback();
  }
  // Clear the global option
  delete sequelize.options.transaction;
});
