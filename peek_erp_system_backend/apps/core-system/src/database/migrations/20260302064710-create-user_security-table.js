'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('user_security', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      user_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
        unique: true,
      },

      password_hash: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },

      pin_hash: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },

      password_changed_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      two_factor_enabled: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },

      two_factor_secret: {
        type: Sequelize.TEXT,
        allowNull: true,
      },

      two_factor_recovery_codes: {
        type: Sequelize.JSON,
        allowNull: true,
      },

      last_failed_login_attempt: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      failed_login_count: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },

      lockout_until: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      last_login_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      last_logout_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      last_password_changed_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      password_change_required: {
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
    //  Constraints
    // ────────────────────────────────────────────────

    // Unique constraint on user_uuid (already implied by unique: true)
    await queryInterface.addConstraint('user_security', {
      fields: ['user_uuid'],
      type: 'unique',
      name: 'user_security_user_uuid_unique',
    });

    // Foreign key to users table
    await queryInterface.addConstraint('user_security', {
      fields: ['user_uuid'],
      type: 'foreign key',
      name: 'user_security_user_uuid_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Optional: FK for audit fields
    await queryInterface.addConstraint('user_security', {
      fields: ['created_by'],
      type: 'foreign key',
      name: 'user_security_created_by_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    });

    await queryInterface.addConstraint('user_security', {
      fields: ['updated_by'],
      type: 'foreign key',
      name: 'user_security_updated_by_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
      allowNull: true,
    });

    // ────────────────────────────────────────────────
    //  Indexes (as defined in model + useful ones)
    // ────────────────────────────────────────────────

    await queryInterface.addIndex('user_security', ['user_uuid'], {
      name: 'user_security_user_uuid_idx',
    });

    // Useful for lockout checks and failed login monitoring
    await queryInterface.addIndex('user_security', ['failed_login_count'], {
      name: 'user_security_failed_login_count_idx',
    });

    await queryInterface.addIndex('user_security', ['lockout_until'], {
      name: 'user_security_lockout_until_idx',
    });

    // Common security queries
    await queryInterface.addIndex('user_security', ['two_factor_enabled'], {
      name: 'user_security_2fa_enabled_idx',
    });

    // For finding accounts that require password change on next login
    await queryInterface.addIndex('user_security', ['password_change_required'], {
      name: 'user_security_password_change_required_idx',
    });

    // Optional – composite index for login-related checks
    // await queryInterface.addIndex('user_security', ['lockout_until', 'failed_login_count']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('user_security');
    // Foreign keys and constraints are dropped automatically
  },
};
