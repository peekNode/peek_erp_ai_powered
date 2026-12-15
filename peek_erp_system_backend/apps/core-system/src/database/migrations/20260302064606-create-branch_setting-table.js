'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('branch_setting', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      setting_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      business_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      branch_uuid: {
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

    // Unique constraint: one override per branch per setting
    await queryInterface.addConstraint('branch_setting', {
      fields: ['branch_uuid', 'setting_uuid'],
      type: 'unique',
      name: 'branch_setting_branch_setting_unique',
    });

    // Foreign key to settings (base definition)
    await queryInterface.addConstraint('branch_setting', {
      fields: ['setting_uuid'],
      type: 'foreign key',
      name: 'branch_setting_setting_uuid_fk',
      references: {
        table: 'settings',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Foreign key to branches
    await queryInterface.addConstraint('branch_setting', {
      fields: ['branch_uuid'],
      type: 'foreign key',
      name: 'branch_setting_branch_uuid_fk',
      references: {
        table: 'branches',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Foreign key to business (for consistency & possible cleanup)
    await queryInterface.addConstraint('branch_setting', {
      fields: ['business_uuid'],
      type: 'foreign key',
      name: 'branch_setting_business_uuid_fk',
      references: {
        table: 'business',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Optional: audit trail to users
    await queryInterface.addConstraint('branch_setting', {
      fields: ['updated_by'],
      type: 'foreign key',
      name: 'branch_setting_updated_by_fk',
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

    // As defined in model – fastest lookup for branch overrides
    await queryInterface.addIndex('branch_setting', ['branch_uuid', 'setting_uuid'], {
      name: 'branch_setting_branch_setting_idx',
    });

    // When looking up all overrides for a business
    await queryInterface.addIndex('branch_setting', ['business_uuid'], {
      name: 'branch_setting_business_uuid_idx',
    });

    // When auditing changes
    await queryInterface.addIndex('branch_setting', ['updated_by'], {
      name: 'branch_setting_updated_by_idx',
    });

    // Optional – useful when checking version / optimistic locking
    // await queryInterface.addIndex('branch_setting', ['version']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('branch_setting');
  },
};
