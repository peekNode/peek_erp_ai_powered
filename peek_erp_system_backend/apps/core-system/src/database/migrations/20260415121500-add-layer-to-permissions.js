'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('permissions', 'layer', {
      type: Sequelize.STRING(50),
      allowNull: true,
    });

    await queryInterface.sequelize.query(`
      UPDATE permissions
      SET layer = 'BACKEND'
      WHERE layer IS NULL
    `);

    await queryInterface.changeColumn('permissions', 'layer', {
      type: Sequelize.STRING(50),
      allowNull: false,
      defaultValue: 'BACKEND',
    });

    await queryInterface.addIndex('permissions', ['layer'], {
      name: 'permissions_layer_idx',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('permissions', 'permissions_layer_idx');
    await queryInterface.removeColumn('permissions', 'layer');
  },
};
