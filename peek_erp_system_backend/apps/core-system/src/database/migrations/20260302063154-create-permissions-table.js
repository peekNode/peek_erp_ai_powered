'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('permissions', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      permission_code: {
        type: Sequelize.STRING(100),
        allowNull: false,
        unique: true,
      },

      module: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },

      resource: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },

      action: {
        type: Sequelize.STRING(50),
        allowNull: false,
      },

      description: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },

      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },

      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.NOW,
      },

      created_by: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      updated_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      updated_by: {
        type: Sequelize.UUID,
        allowNull: true,
      },

      is_deleted: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },

      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      deleted_by: {
        type: Sequelize.UUID,
        allowNull: true,
      },
    });

    // ────────────────────────────────────────────────
    //  Indexes defined in the model
    // ────────────────────────────────────────────────

    // Unique index on permission_code (already implied by unique: true, but explicit name is clearer)
    await queryInterface.addConstraint('permissions', {
      fields: ['permission_code'],
      type: 'unique',
      name: 'permissions_permission_code_unique',
    });

    // Composite index on module + resource + action (most important for permission checks)
    await queryInterface.addIndex('permissions', ['module', 'resource', 'action'], {
      name: 'permissions_module_resource_action_idx',
    });

    // Optional – frequently useful in permission systems
    // await queryInterface.addIndex('permissions', ['is_active']);
    // await queryInterface.addIndex('permissions', ['created_by']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('permissions');
  },
};
