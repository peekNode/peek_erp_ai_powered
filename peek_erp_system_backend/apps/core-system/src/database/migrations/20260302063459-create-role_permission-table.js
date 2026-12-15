'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('role_permissions', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      role_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      permission_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      created_by: {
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
    //  Constraints
    // ────────────────────────────────────────────────

    // Unique constraint → one role can have each permission only once
    await queryInterface.addConstraint('role_permissions', {
      fields: ['role_uuid', 'permission_uuid'],
      type: 'unique',
      name: 'role_permissions_unique_role_permission',
    });

    // Foreign key → role
    await queryInterface.addConstraint('role_permissions', {
      fields: ['role_uuid'],
      type: 'foreign key',
      name: 'role_permissions_role_uuid_fk',
      references: {
        table: 'roles',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Foreign key → permission
    await queryInterface.addConstraint('role_permissions', {
      fields: ['permission_uuid'],
      type: 'foreign key',
      name: 'role_permissions_permission_uuid_fk',
      references: {
        table: 'permissions',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // ────────────────────────────────────────────────
    //  Indexes (as defined in model + useful ones)
    // ────────────────────────────────────────────────

    await queryInterface.addIndex('role_permissions', ['role_uuid'], {
      name: 'role_permissions_role_uuid_idx',
    });

    await queryInterface.addIndex('role_permissions', ['permission_uuid'], {
      name: 'role_permissions_permission_uuid_idx',
    });

    // Very common & performance-critical lookup
    await queryInterface.addIndex('role_permissions', ['role_uuid', 'permission_uuid'], {
      name: 'role_permissions_role_permission_idx',
    });

    // Optional – if you often query the other direction
    // await queryInterface.addIndex('role_permissions', ['permission_uuid', 'role_uuid']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('role_permissions');
    // Foreign keys and constraints are dropped automatically with the table
  },
};
