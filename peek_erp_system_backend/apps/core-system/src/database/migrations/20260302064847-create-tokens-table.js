'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('tokens', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      token_id: {
        type: Sequelize.STRING(100),
        allowNull: false,
        unique: true,
      },

      token: {
        type: Sequelize.TEXT,
        allowNull: false,
        // note: stores bcrypt hash of the actual token value
      },

      token_type: {
        type: Sequelize.ENUM('access', 'refresh', 'api_key', 'personal_access', 'others'),
        allowNull: false,
      },

      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      name: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },

      description: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },

      scopes: {
        type: Sequelize.JSON,
        allowNull: true,
      },

      expires_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      revoked_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      last_used_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      ip_address: {
        type: Sequelize.STRING(45),
        allowNull: true,
      },

      user_agent: {
        type: Sequelize.STRING(255),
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
    //  Sequence for token_id (TOK-00000001, ...)
    // ────────────────────────────────────────────────
    await queryInterface.sequelize.query(`
      CREATE SEQUENCE token_id_seq
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        CACHE 1;
    `);

    // ────────────────────────────────────────────────
    //  Constraints
    // ────────────────────────────────────────────────

    // Unique constraint on token_id
    await queryInterface.addConstraint('tokens', {
      fields: ['token_id'],
      type: 'unique',
      name: 'tokens_token_id_unique',
    });

    // Foreign key to users
    await queryInterface.addConstraint('tokens', {
      fields: ['user_id'],
      type: 'foreign key',
      name: 'tokens_user_id_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Optional: audit trail FKs
    await queryInterface.addConstraint('tokens', {
      fields: ['created_by'],
      type: 'foreign key',
      name: 'tokens_created_by_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    });

    await queryInterface.addConstraint('tokens', {
      fields: ['updated_by'],
      type: 'foreign key',
      name: 'tokens_updated_by_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
      allowNull: true,
    });

    // ────────────────────────────────────────────────
    //  Indexes
    // ────────────────────────────────────────────────

    // From model definition
    await queryInterface.addIndex('tokens', ['user_id'], {
      name: 'tokens_user_id_idx',
    });

    await queryInterface.addIndex('tokens', ['token_id'], {
      name: 'tokens_token_id_idx',
    });

    await queryInterface.addIndex('tokens', ['expires_at'], {
      name: 'tokens_expires_at_idx',
    });

    // Very useful for cleanup / revocation checks
    await queryInterface.addIndex('tokens', ['revoked_at'], {
      name: 'tokens_revoked_at_idx',
    });

    // Common queries
    await queryInterface.addIndex('tokens', ['token_type'], {
      name: 'tokens_token_type_idx',
    });

    // For finding active tokens quickly
    await queryInterface.addIndex('tokens', ['user_id', 'token_type', 'revoked_at', 'expires_at'], {
      name: 'tokens_user_type_active_idx',
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('tokens');

    // Clean up sequence
    await queryInterface.sequelize.query(`
      DROP SEQUENCE IF EXISTS token_id_seq;
    `);
  },
};
