'use strict';

const { syncCodeSequences } = require('../sync-code-sequences');

/**
 * Repairs databases that were seeded before the seeders advanced the code
 * sequences (creating a user or role failed with a duplicate code).
 */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await syncCodeSequences(queryInterface);
  },

  async down() {
    // Nothing to undo: sequences are only moved forward.
  },
};
