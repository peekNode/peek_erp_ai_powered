'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('branch_customer_display', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },
      branch_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
        unique: true,
      },
      enabled: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      branding_image_url: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      carousel_interval_ms: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 8000,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.NOW,
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      created_by: {
        type: Sequelize.UUID,
        allowNull: true,
      },
      updated_by: {
        type: Sequelize.UUID,
        allowNull: true,
      },
      deleted_by: {
        type: Sequelize.UUID,
        allowNull: true,
      },
    });

    await queryInterface.addIndex('branch_customer_display', ['branch_uuid', 'enabled']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('branch_customer_display');
  },
};
