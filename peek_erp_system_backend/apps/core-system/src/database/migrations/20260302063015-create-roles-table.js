'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('roles', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      role_code: {
        type: Sequelize.STRING(50),
        allowNull: false,
        unique: true,
      },

      name: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },

      description: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },

      role_type: {
        type: Sequelize.ENUM('system', 'super_admin', 'admin', 'owner', 'branch_manager', 'custom'),
        allowNull: false,
      },

      priority: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },

      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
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

    // Create sequence used by the beforeCreate hook
    await queryInterface.sequelize.query(`
      CREATE SEQUENCE role_code_seq
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        CACHE 1;
    `);

    // Explicit unique index on role_code (even though unique: true already creates one)
    await queryInterface.addConstraint('roles', {
      fields: ['role_code'],
      type: 'unique',
      name: 'roles_role_code_unique',
    });

    // Additional indexes defined in the model
    await queryInterface.addIndex('roles', ['is_active'], {
      name: 'roles_is_active_idx',
    });

    // Optional – useful in most systems
    // await queryInterface.addIndex('roles', ['role_type']);
    // await queryInterface.addIndex('roles', ['priority']);
    // await queryInterface.addIndex('roles', ['created_by']);
  },

  async down(queryInterface, Sequelize) {
    // Drop in reverse order (important when there are dependencies)

    await queryInterface.dropTable('roles');

    // Also remove the sequence
    await queryInterface.sequelize.query(`
      DROP SEQUENCE IF EXISTS role_code_seq;
    `);
  },
};
