'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('roles_hierarchy', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      parent_role_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      child_role_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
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

    // Unique constraint on (parent_role_uuid, child_role_uuid) pair
    // Prevents the same parent → child relationship from being added multiple times
    await queryInterface.addConstraint('roles_hierarchy', {
      fields: ['parent_role_uuid', 'child_role_uuid'],
      type: 'unique',
      name: 'roles_hierarchy_unique_parent_child',
    });

    // Foreign key to roles table - parent
    await queryInterface.addConstraint('roles_hierarchy', {
      fields: ['parent_role_uuid'],
      type: 'foreign key',
      name: 'roles_hierarchy_parent_role_uuid_fk',
      references: {
        table: 'roles',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Foreign key to roles table - child
    await queryInterface.addConstraint('roles_hierarchy', {
      fields: ['child_role_uuid'],
      type: 'foreign key',
      name: 'roles_hierarchy_child_role_uuid_fk',
      references: {
        table: 'roles',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Indexes declared in the model
    await queryInterface.addIndex('roles_hierarchy', ['parent_role_uuid'], {
      name: 'roles_hierarchy_parent_role_uuid_idx',
    });

    await queryInterface.addIndex('roles_hierarchy', ['child_role_uuid'], {
      name: 'roles_hierarchy_child_role_uuid_idx',
    });

    // Very useful composite index for hierarchy traversal
    // (especially when querying "all descendants of X" or "immediate children")
    await queryInterface.addIndex('roles_hierarchy', ['parent_role_uuid', 'child_role_uuid'], {
      name: 'roles_hierarchy_parent_child_idx',
    });

    // Optional – if you frequently query upward (who manages me?)
    // await queryInterface.addIndex('roles_hierarchy', ['child_role_uuid', 'parent_role_uuid']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('roles_hierarchy');
    // Foreign keys and constraints are automatically dropped with the table
  },
};
