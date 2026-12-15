'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('settings', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      category_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      key: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },

      label: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },

      data_type: {
        type: Sequelize.STRING(20),
        allowNull: false,
        // You might want to consider ENUM in some projects:
        // type: Sequelize.ENUM('string', 'number', 'boolean', 'json', 'array', 'date', ...),
      },

      default_value: {
        type: Sequelize.TEXT,
        allowNull: true,
      },

      validation_rules: {
        type: Sequelize.JSON,
        allowNull: true,
      },

      is_user_level: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },

      is_business_level: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },

      is_branch_level: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },

      is_secret: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },

      is_system: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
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

    // Unique constraint on (category + key) – most important business rule
    await queryInterface.addConstraint('settings', {
      fields: ['category_uuid', 'key'],
      type: 'unique',
      name: 'settings_category_key_unique',
    });

    // Foreign key to settings_category
    await queryInterface.addConstraint('settings', {
      fields: ['category_uuid'],
      type: 'foreign key',
      name: 'settings_category_uuid_fk',
      references: {
        table: 'settings_category',
        field: 'uuid',
      },
      onDelete: 'RESTRICT', // or 'CASCADE' depending on your preference
      onUpdate: 'CASCADE',
    });

    // Optional: FK to users table for created_by / updated_by
    // (uncomment if you want strict referential integrity)

    await queryInterface.addConstraint('settings', {
      fields: ['created_by'],
      type: 'foreign key',
      name: 'settings_created_by_fk',
      references: { table: 'users', field: 'uuid' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    });

    await queryInterface.addConstraint('settings', {
      fields: ['updated_by'],
      type: 'foreign key',
      name: 'settings_updated_by_fk',
      references: { table: 'users', field: 'uuid' },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    });

    // ────────────────────────────────────────────────
    //  Indexes
    // ────────────────────────────────────────────────

    // The composite unique index is already created by addConstraint above
    // but we can give it a more explicit name if needed

    // Fast lookup by category
    await queryInterface.addIndex('settings', ['category_uuid'], {
      name: 'settings_category_uuid_idx',
    });

    // Very common: get setting by key within a category
    await queryInterface.addIndex('settings', ['category_uuid', 'key'], {
      name: 'settings_category_key_idx',
    });

    // Useful when filtering system vs custom settings
    await queryInterface.addIndex('settings', ['is_system'], {
      name: 'settings_is_system_idx',
    });

    // If you often query by scope
    await queryInterface.addIndex(
      'settings',
      ['is_user_level', 'is_business_level', 'is_branch_level'],
      {
        name: 'settings_scope_levels_idx',
      },
    );

    // Optional – if you frequently look for secret settings
    // await queryInterface.addIndex('settings', ['is_secret']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('settings');
    // Foreign keys and constraints are dropped automatically with the table
  },
};
