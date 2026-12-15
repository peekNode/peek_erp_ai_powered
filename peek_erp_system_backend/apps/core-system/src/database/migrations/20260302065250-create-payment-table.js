'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('payment', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      business_id: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      subscription_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      amount: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
      },

      payment_method: {
        type: Sequelize.ENUM('card', 'bank_transfer', 'wallet', 'manual'),
        allowNull: false,
      },

      payment_provider: {
        type: Sequelize.STRING(50),
        allowNull: false,
      },

      provider_transaction_id: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },

      payment_status: {
        type: Sequelize.ENUM('pending', 'succeeded', 'failed', 'refunded', 'cancelled', 'others'),
        allowNull: false,
      },

      payment_date: {
        type: Sequelize.DATE,
        allowNull: false,
      },

      failure_reason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },

      refund_amount: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
        defaultValue: 0,
      },

      refunded_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      invoice_number: {
        type: Sequelize.STRING(50),
        allowNull: true,
      },

      metadata: {
        type: Sequelize.JSON,
        allowNull: true,
      },

      created_by: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      updated_by: {
        type: Sequelize.UUID,
        allowNull: true,
      },

      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },

      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },

      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
    });

    // ────────────────────────────────────────────────
    //  Constraints
    // ────────────────────────────────────────────────

    // Foreign key to business
    await queryInterface.addConstraint('payment', {
      fields: ['business_id'],
      type: 'foreign key',
      name: 'payment_business_id_fk',
      references: {
        table: 'business',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Foreign key to subscription
    await queryInterface.addConstraint('payment', {
      fields: ['subscription_uuid'],
      type: 'foreign key',
      name: 'payment_subscription_uuid_fk',
      references: {
        table: 'subscription',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Optional: audit trail
    await queryInterface.addConstraint('payment', {
      fields: ['created_by'],
      type: 'foreign key',
      name: 'payment_created_by_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    });

    await queryInterface.addConstraint('payment', {
      fields: ['updated_by'],
      type: 'foreign key',
      name: 'payment_updated_by_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
      allowNull: true,
    });

    // Unique constraint on provider_transaction_id (recommended)
    await queryInterface.addConstraint('payment', {
      fields: ['provider_transaction_id'],
      type: 'unique',
      name: 'payment_provider_transaction_id_unique',
      allowNull: true,
    });

    // ────────────────────────────────────────────────
    //  Indexes
    // ────────────────────────────────────────────────

    // From model definition – very useful for subscription payment history
    await queryInterface.addIndex(
      'payment',
      ['subscription_uuid', 'payment_status', 'payment_date'],
      {
        name: 'payment_subscription_status_date_idx',
      },
    );

    // Common queries
    await queryInterface.addIndex('payment', ['business_id', 'payment_status'], {
      name: 'payment_business_status_idx',
    });

    await queryInterface.addIndex('payment', ['payment_status'], {
      name: 'payment_status_idx',
    });

    await queryInterface.addIndex('payment', ['payment_date'], {
      name: 'payment_payment_date_idx',
    });

    // For reconciliation / finding specific transactions
    await queryInterface.addIndex('payment', ['provider_transaction_id'], {
      name: 'payment_provider_tx_id_idx',
    });

    // For monthly/annual reporting
    await queryInterface.addIndex('payment', ['payment_date', 'amount'], {
      name: 'payment_date_amount_idx',
    });

    // Optional – if you frequently filter by payment method/provider
    // await queryInterface.addIndex('payment', ['payment_method']);
    // await queryInterface.addIndex('payment', ['payment_provider']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('payment');
  },
};
