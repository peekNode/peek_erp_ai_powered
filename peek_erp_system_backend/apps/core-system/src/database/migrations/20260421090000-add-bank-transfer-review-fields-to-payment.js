'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('payment', 'bank_reference', {
      type: Sequelize.STRING(120),
      allowNull: true,
    });
    await queryInterface.addColumn('payment', 'payer_name', {
      type: Sequelize.STRING(150),
      allowNull: true,
    });
    await queryInterface.addColumn('payment', 'receipt_url', {
      type: Sequelize.STRING(600),
      allowNull: true,
    });
    await queryInterface.addColumn('payment', 'review_status', {
      type: Sequelize.ENUM('not_required', 'pending_review', 'approved', 'rejected'),
      allowNull: false,
      defaultValue: 'not_required',
    });
    await queryInterface.addColumn('payment', 'reviewed_by', {
      type: Sequelize.UUID,
      allowNull: true,
    });
    await queryInterface.addColumn('payment', 'reviewed_at', {
      type: Sequelize.DATE,
      allowNull: true,
    });
    await queryInterface.addColumn('payment', 'review_note', {
      type: Sequelize.TEXT,
      allowNull: true,
    });

    await queryInterface.addIndex('payment', ['business_id', 'payment_method', 'review_status'], {
      name: 'payment_business_method_review_idx',
    });
    await queryInterface.addIndex('payment', ['review_status', 'payment_date'], {
      name: 'payment_review_status_date_idx',
    });

    await queryInterface.addConstraint('payment', {
      fields: ['reviewed_by'],
      type: 'foreign key',
      name: 'payment_reviewed_by_fk',
      references: { table: 'users', field: 'uuid' },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
      allowNull: true,
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeConstraint('payment', 'payment_reviewed_by_fk');
    await queryInterface.removeIndex('payment', 'payment_review_status_date_idx');
    await queryInterface.removeIndex('payment', 'payment_business_method_review_idx');

    await queryInterface.removeColumn('payment', 'review_note');
    await queryInterface.removeColumn('payment', 'reviewed_at');
    await queryInterface.removeColumn('payment', 'reviewed_by');
    await queryInterface.removeColumn('payment', 'review_status');
    await queryInterface.removeColumn('payment', 'receipt_url');
    await queryInterface.removeColumn('payment', 'payer_name');
    await queryInterface.removeColumn('payment', 'bank_reference');

    // NOTE: sequelize-cli doesn't drop ENUM types automatically on Postgres.
  },
};
