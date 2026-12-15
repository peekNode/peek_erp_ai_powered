'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('subscription_plan', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      name: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },

      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },

      plan_type: {
        type: Sequelize.ENUM('free', 'trial', 'paid', 'enterprise'),
        allowNull: false,
      },

      billing_cycle: {
        type: Sequelize.ENUM('monthly', 'yearly', 'custom'),
        allowNull: false,
      },

      price: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: true,
      },

      trial_days: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },

      grace_period_days: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },

      max_users: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },

      max_branches: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },

      max_storage_mb: {
        type: Sequelize.BIGINT,
        allowNull: true,
      },

      feature_config: {
        type: Sequelize.JSON,
        allowNull: true,
      },

      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },

      is_public: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },

      version: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },

      created_by: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      updated_by: {
        type: Sequelize.UUID,
        allowNull: true,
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
    //  Constraints & Indexes
    // ────────────────────────────────────────────────

    // Unique name per plan type (optional but very common)
    await queryInterface.addConstraint('subscription_plan', {
      fields: ['name', 'plan_type'],
      type: 'unique',
      name: 'subscription_plan_name_type_unique',
    });

    // Index from model definition
    await queryInterface.addIndex('subscription_plan', ['is_active', 'plan_type'], {
      name: 'subscription_plan_active_type_idx',
    });

    // Frequently used filters
    await queryInterface.addIndex('subscription_plan', ['is_active'], {
      name: 'subscription_plan_is_active_idx',
    });

    await queryInterface.addIndex('subscription_plan', ['plan_type'], {
      name: 'subscription_plan_plan_type_idx',
    });

    await queryInterface.addIndex('subscription_plan', ['is_public'], {
      name: 'subscription_plan_is_public_idx',
    });

    // Useful for listing visible plans quickly
    await queryInterface.addIndex('subscription_plan', ['is_active', 'is_public', 'plan_type'], {
      name: 'subscription_plan_visible_idx',
    });

    // Optional – audit trail
    // await queryInterface.addIndex('subscription_plan', ['created_by']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('subscription_plan');
  },
};
