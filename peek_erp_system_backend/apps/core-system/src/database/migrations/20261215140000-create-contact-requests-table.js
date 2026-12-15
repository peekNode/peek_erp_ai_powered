'use strict';

/** Requests for a demo or for the application, sent from the public website. */

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const { UUID, UUIDV4, STRING, INTEGER, DATE, NOW } = Sequelize;
    await queryInterface.createTable('contact_requests', {
      uuid: { type: UUID, primaryKey: true, defaultValue: UUIDV4, allowNull: false },
      request_type: { type: STRING(20), allowNull: false },
      name: { type: STRING(100), allowNull: false },
      business_name: { type: STRING(150), allowNull: false },
      email: { type: STRING(150), allowNull: false },
      phone: { type: STRING(25), allowNull: false },
      business_type: { type: STRING(60), allowNull: true },
      branch_count: { type: INTEGER, allowNull: true },
      message: { type: STRING(1000), allowNull: true },
      status: { type: STRING(20), allowNull: false, defaultValue: 'new' },
      note: { type: STRING(500), allowNull: true },
      handled_by: { type: UUID, allowNull: true },
      handled_at: { type: DATE, allowNull: true },
      created_at: { type: DATE, allowNull: false, defaultValue: NOW },
      updated_at: { type: DATE, allowNull: true },
    });
    await queryInterface.addIndex('contact_requests', ['status', 'created_at']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('contact_requests');
  },
};
