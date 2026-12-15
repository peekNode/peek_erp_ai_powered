'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('business_setting', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      setting_id: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      business_id: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      value: {
        type: Sequelize.TEXT,
        allowNull: true,
      },

      version: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 1,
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

    // Unique constraint: one override per business per setting
    await queryInterface.addConstraint('business_setting', {
      fields: ['business_id', 'setting_id'],
      type: 'unique',
      name: 'business_setting_business_setting_unique',
    });

    // Foreign key to settings (the base/definition table)
    await queryInterface.addConstraint('business_setting', {
      fields: ['setting_id'],
      type: 'foreign key',
      name: 'business_setting_setting_id_fk',
      references: {
        table: 'settings',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Foreign key to business
    await queryInterface.addConstraint('business_setting', {
      fields: ['business_id'],
      type: 'foreign key',
      name: 'business_setting_business_id_fk',
      references: {
        table: 'business',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Optional: audit trail to users table
    await queryInterface.addConstraint('business_setting', {
      fields: ['updated_by'],
      type: 'foreign key',
      name: 'business_setting_updated_by_fk',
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

    // As defined in model – fastest way to get all overrides for a business
    await queryInterface.addIndex('business_setting', ['business_id', 'setting_id'], {
      name: 'business_setting_business_setting_idx',
    });

    // Useful when looking up who changed what
    await queryInterface.addIndex('business_setting', ['updated_by'], {
      name: 'business_setting_updated_by_idx',
    });

    // When cleaning up or auditing deleted records
    // await queryInterface.addIndex('business_setting', ['deleted_at']);

    // When checking version history or conflicts
    // await queryInterface.addIndex('business_setting', ['version']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('business_setting');
  },
};
