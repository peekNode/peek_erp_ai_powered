'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('permission_groups', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },
      name: {
        type: Sequelize.STRING(120),
        allowNull: false,
      },
      description: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.NOW,
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.NOW,
      },
      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
    });

    await queryInterface.addConstraint('permission_groups', {
      fields: ['name'],
      type: 'unique',
      name: 'permission_groups_name_unique',
    });

    await queryInterface.addIndex('permission_groups', ['name'], {
      name: 'permission_groups_name_idx',
    });

    await queryInterface.createTable('group_permissions', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },
      group_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },
      permission_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.NOW,
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.NOW,
      },
      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
    });

    await queryInterface.addConstraint('group_permissions', {
      fields: ['group_uuid', 'permission_uuid'],
      type: 'unique',
      name: 'group_permissions_unique_group_permission',
    });

    await queryInterface.addConstraint('group_permissions', {
      fields: ['group_uuid'],
      type: 'foreign key',
      name: 'group_permissions_group_uuid_fk',
      references: {
        table: 'permission_groups',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    await queryInterface.addConstraint('group_permissions', {
      fields: ['permission_uuid'],
      type: 'foreign key',
      name: 'group_permissions_permission_uuid_fk',
      references: {
        table: 'permissions',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    await queryInterface.addIndex('group_permissions', ['group_uuid'], {
      name: 'group_permissions_group_uuid_idx',
    });

    await queryInterface.addIndex('group_permissions', ['permission_uuid'], {
      name: 'group_permissions_permission_uuid_idx',
    });

    await queryInterface.addIndex('group_permissions', ['group_uuid', 'permission_uuid'], {
      name: 'group_permissions_group_permission_idx',
    });

    await queryInterface.createTable('role_groups', {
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
      group_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.NOW,
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.NOW,
      },
      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
    });

    await queryInterface.addConstraint('role_groups', {
      fields: ['role_uuid', 'group_uuid'],
      type: 'unique',
      name: 'role_groups_unique_role_group',
    });

    await queryInterface.addConstraint('role_groups', {
      fields: ['role_uuid'],
      type: 'foreign key',
      name: 'role_groups_role_uuid_fk',
      references: {
        table: 'roles',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    await queryInterface.addConstraint('role_groups', {
      fields: ['group_uuid'],
      type: 'foreign key',
      name: 'role_groups_group_uuid_fk',
      references: {
        table: 'permission_groups',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    await queryInterface.addIndex('role_groups', ['role_uuid'], {
      name: 'role_groups_role_uuid_idx',
    });

    await queryInterface.addIndex('role_groups', ['group_uuid'], {
      name: 'role_groups_group_uuid_idx',
    });

    await queryInterface.addIndex('role_groups', ['role_uuid', 'group_uuid'], {
      name: 'role_groups_role_group_idx',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('role_groups');
    await queryInterface.dropTable('group_permissions');
    await queryInterface.dropTable('permission_groups');
  },
};
