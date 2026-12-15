'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('card', {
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

      card_holder_name: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },

      last_four_digits: {
        type: Sequelize.CHAR(4),
        allowNull: false,
      },

      brand: {
        type: Sequelize.ENUM('visa', 'mastercard', 'amex', 'other'),
        allowNull: false,
      },

      expiry_month: {
        type: Sequelize.INTEGER,
        allowNull: false,
        validate: { min: 1, max: 12 },
      },

      expiry_year: {
        type: Sequelize.INTEGER,
        allowNull: false,
        validate: { min: 2020 },
      },

      provider_token: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },

      payment_provider: {
        type: Sequelize.ENUM('stripe', 'paypal', 'internal', 'other'),
        allowNull: false,
      },

      is_default: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },

      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },

      billing_address_line1: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },

      billing_address_line2: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },

      billing_city: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },

      billing_state: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },

      billing_postal_code: {
        type: Sequelize.STRING(20),
        allowNull: true,
      },

      billing_country: {
        type: Sequelize.CHAR(2),
        allowNull: true,
        // ISO 3166-1 alpha-2 country code (e.g. 'LK', 'US', 'GB')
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
    //  Constraints
    // ────────────────────────────────────────────────

    // Foreign key to business
    await queryInterface.addConstraint('card', {
      fields: ['business_id'],
      type: 'foreign key',
      name: 'card_business_id_fk',
      references: {
        table: 'business',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Optional: audit trail foreign keys
    await queryInterface.addConstraint('card', {
      fields: ['created_by'],
      type: 'foreign key',
      name: 'card_created_by_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    });

    await queryInterface.addConstraint('card', {
      fields: ['updated_by'],
      type: 'foreign key',
      name: 'card_updated_by_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
      allowNull: true,
    });

    await queryInterface.addConstraint('card', {
      fields: ['deleted_by'],
      type: 'foreign key',
      name: 'card_deleted_by_fk',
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

    // From model definition
    await queryInterface.addIndex('card', ['business_id', 'is_active'], {
      name: 'card_business_active_idx',
    });

    // Very common lookups
    await queryInterface.addIndex('card', ['business_id', 'is_default'], {
      name: 'card_business_default_idx',
    });

    await queryInterface.addIndex('card', ['business_id'], {
      name: 'card_business_id_idx',
    });

    await queryInterface.addIndex('card', ['payment_provider'], {
      name: 'card_provider_idx',
    });

    await queryInterface.addIndex('card', ['brand'], {
      name: 'card_brand_idx',
    });

    // Useful for expiry checks / cleanup jobs
    await queryInterface.addIndex('card', ['expiry_year', 'expiry_month'], {
      name: 'card_expiry_idx',
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('card');
  },
};
