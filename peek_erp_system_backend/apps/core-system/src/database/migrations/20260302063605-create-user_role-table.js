'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('user_roles', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      user_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      role_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      branch_uuid: {
        type: Sequelize.UUID,
        allowNull: true,
      },

      assigned_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.NOW,
      },

      assigned_by: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      expires_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },

      is_deleted: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
    });

    // ────────────────────────────────────────────────
    //  Constraints
    // ────────────────────────────────────────────────

    // Unique constraint: same user + role + branch combination can exist only once
    await queryInterface.addConstraint('user_roles', {
      fields: ['user_uuid', 'role_uuid', 'branch_uuid'],
      type: 'unique',
      name: 'user_roles_unique_user_role_branch',
    });

    // Foreign keys
    await queryInterface.addConstraint('user_roles', {
      fields: ['user_uuid'],
      type: 'foreign key',
      name: 'user_roles_user_uuid_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    await queryInterface.addConstraint('user_roles', {
      fields: ['role_uuid'],
      type: 'foreign key',
      name: 'user_roles_role_uuid_fk',
      references: {
        table: 'roles',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // FK user_roles.branch_uuid -> branches.uuid is added in
    // 20260302063900-add-user_roles-branch-fk.js, because branches is created after this migration.

    // ────────────────────────────────────────────────
    //  Indexes (as defined in model + useful composites)
    // ────────────────────────────────────────────────

    await queryInterface.addIndex('user_roles', ['user_uuid'], {
      name: 'user_roles_user_uuid_idx',
    });

    await queryInterface.addIndex('user_roles', ['role_uuid'], {
      name: 'user_roles_role_uuid_idx',
    });

    await queryInterface.addIndex('user_roles', ['branch_uuid'], {
      name: 'user_roles_branch_uuid_idx',
    });

    // Most common lookup: all roles for a user (optionally scoped by branch)
    await queryInterface.addIndex('user_roles', ['user_uuid', 'is_active', 'expires_at'], {
      name: 'user_roles_user_active_expires_idx',
    });

    // Useful when checking if user has specific role (possibly in branch context)
    await queryInterface.addIndex('user_roles', ['user_uuid', 'role_uuid', 'branch_uuid'], {
      name: 'user_roles_user_role_branch_idx',
    });

    // Optional: if you frequently query expired assignments
    // await queryInterface.addIndex('user_roles', ['expires_at']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('user_roles');
    // Foreign keys and constraints are dropped automatically with the table
  },
};
