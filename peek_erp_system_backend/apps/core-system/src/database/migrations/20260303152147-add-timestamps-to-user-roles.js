'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // Add created_at
    await queryInterface.addColumn('user_roles', 'created_at', {
      type: Sequelize.DATE,
      allowNull: false,
      defaultValue: Sequelize.NOW,
    });

    // Add updated_at
    await queryInterface.addColumn('user_roles', 'updated_at', {
      type: Sequelize.DATE,
      allowNull: false,
      defaultValue: Sequelize.NOW,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('user_roles', 'created_at');
    await queryInterface.removeColumn('user_roles', 'updated_at');
  },
};
