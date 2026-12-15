'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('settings_category', {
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

    // Unique constraint on name (very common for category names)
    await queryInterface.addConstraint('settings_category', {
      fields: ['name'],
      type: 'unique',
      name: 'settings_category_name_unique',
    });

    // Index on name (as defined in model)
    await queryInterface.addIndex('settings_category', ['name'], {
      name: 'settings_category_name_idx',
    });

    // Useful for audit / filtering by creator
    await queryInterface.addIndex('settings_category', ['created_by'], {
      name: 'settings_category_created_by_idx',
    });

    // Optional – if you frequently query active categories (non-deleted)
    // await queryInterface.addIndex('settings_category', ['deleted_at'], {
    //   name: 'settings_category_deleted_at_idx',
    // });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('settings_category');
    // Foreign keys and constraints are dropped automatically with the table
  },
};
