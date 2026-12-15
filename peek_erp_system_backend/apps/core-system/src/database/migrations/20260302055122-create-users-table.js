'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('users', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      user_code: {
        type: Sequelize.STRING(30),
        allowNull: false,
        unique: true,
      },

      username: {
        type: Sequelize.STRING(50),
        allowNull: false,
        unique: true,
      },

      email: {
        type: Sequelize.STRING(150),
        allowNull: false,
        unique: true,
      },

      first_name: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },

      last_name: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },

      account_type: {
        type: Sequelize.ENUM('internal', 'external', 'system'),
        allowNull: false,
      },

      status: {
        type: Sequelize.ENUM('active', 'inactive', 'locked'),
        allowNull: false,
        defaultValue: 'active',
      },

      is_deleted: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },

      created_by: {
        type: Sequelize.UUID,
        allowNull: true,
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
    //  Create sequence for user_code (USR-00000001 style)
    // ────────────────────────────────────────────────
    await queryInterface.sequelize.query(`
      CREATE SEQUENCE user_code_seq
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        CACHE 1;
    `);

    // Optional: give the sequence to a specific schema/user if needed
    // await queryInterface.sequelize.query(`ALTER SEQUENCE user_code_seq OWNER TO your_db_user;`);

    // ────────────────────────────────────────────────
    //  Add indexes (most important ones)
    // ────────────────────────────────────────────────
    await queryInterface.addIndex('users', ['user_code'], {
      unique: true,
      name: 'users_user_code_unique',
    });

    await queryInterface.addIndex('users', ['username'], {
      unique: true,
      name: 'users_username_unique',
    });

    await queryInterface.addIndex('users', ['email'], {
      unique: true,
      name: 'users_email_unique',
    });

    // Optional – useful composite / frequent query indexes
    // await queryInterface.addIndex('users', ['status', 'account_type']);
    // await queryInterface.addIndex('users', ['created_by']);
  },

  async down(queryInterface, Sequelize) {
    // Drop in reverse order

    await queryInterface.dropTable('users');

    // Important: also drop the sequence
    await queryInterface.sequelize.query(`
      DROP SEQUENCE IF EXISTS user_code_seq;
    `);
  },
};
