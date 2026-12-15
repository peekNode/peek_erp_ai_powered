'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('subscription', {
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

      subscription_plan_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      status: {
        type: Sequelize.ENUM('trialing', 'active', 'past_due', 'cancelled', 'expired', 'suspended'),
        allowNull: false,
        defaultValue: 'trialing',
      },

      start_date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },

      end_date: {
        type: Sequelize.DATEONLY,
        allowNull: true,
      },

      next_billing_date: {
        type: Sequelize.DATEONLY,
        allowNull: true,
      },

      cancelled_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      cancellation_reason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },

      auto_renew: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },

      trial_ends_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      grace_period_ends_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      price_at_subscription: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
      },

      currency_code: {
        type: Sequelize.CHAR(3),
        allowNull: false,
      },

      discount_percentage: {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: false,
        defaultValue: 0,
      },

      tax_percentage: {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: false,
        defaultValue: 0,
      },

      created_by: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      deleted_by: {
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
    await queryInterface.addConstraint('subscription', {
      fields: ['business_id'],
      type: 'foreign key',
      name: 'subscription_business_id_fk',
      references: {
        table: 'business',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Foreign key to subscription_plan
    await queryInterface.addConstraint('subscription', {
      fields: ['subscription_plan_uuid'],
      type: 'foreign key',
      name: 'subscription_plan_uuid_fk',
      references: {
        table: 'subscription_plan',
        field: 'uuid',
      },
      onDelete: 'RESTRICT', // prevent deleting plan if subscriptions exist
      onUpdate: 'CASCADE',
    });

    // Optional: audit trail
    await queryInterface.addConstraint('subscription', {
      fields: ['created_by'],
      type: 'foreign key',
      name: 'subscription_created_by_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    });

    await queryInterface.addConstraint('subscription', {
      fields: ['deleted_by'],
      type: 'foreign key',
      name: 'subscription_deleted_by_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
      allowNull: true,
    });

    // ────────────────────────────────────────────────
    //  Indexes
    // ────────────────────────────────────────────────

    // From model definition – good for finding current subscriptions per business
    await queryInterface.addIndex(
      'subscription',
      ['business_id', 'subscription_plan_uuid', 'status'],
      {
        name: 'subscription_business_plan_status_idx',
      },
    );

    // Most common queries
    await queryInterface.addIndex('subscription', ['business_id', 'status'], {
      name: 'subscription_business_status_idx',
    });

    await queryInterface.addIndex('subscription', ['status'], {
      name: 'subscription_status_idx',
    });

    // For upcoming billing / expiration checks
    await queryInterface.addIndex('subscription', ['next_billing_date'], {
      name: 'subscription_next_billing_date_idx',
    });

    await queryInterface.addIndex('subscription', ['end_date'], {
      name: 'subscription_end_date_idx',
    });

    // For finding active/trialing subscriptions quickly
    await queryInterface.addIndex('subscription', ['status', 'auto_renew'], {
      name: 'subscription_status_autorenew_idx',
    });

    // Optional – if you frequently check trial/grace periods
    // await queryInterface.addIndex('subscription', ['trial_ends_at']);
    // await queryInterface.addIndex('subscription', ['grace_period_ends_at']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('subscription');
  },
};
