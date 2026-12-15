'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('setting_audit_log', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      setting_audit_log_code: {
        type: Sequelize.STRING(50),
        allowNull: true,
        // optional short reference code – can be made unique if desired
      },

      id: {
        type: Sequelize.UUID,
        allowNull: false,
        // appears to be a duplicate / legacy ID field – consider removing if uuid already exists
      },

      setting_id: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      scope: {
        type: Sequelize.STRING(20),
        allowNull: false,
        // e.g. 'global', 'user', 'business', 'branch'
      },

      scope_id: {
        type: Sequelize.UUID,
        allowNull: false,
        // uuid of the user/business/branch this change applies to
      },

      old_value: {
        type: Sequelize.TEXT,
        allowNull: true,
      },

      new_value: {
        type: Sequelize.TEXT,
        allowNull: true,
      },

      changed_by: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      changed_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.NOW,
      },

      updated_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      updated_by: {
        type: Sequelize.UUID,
        allowNull: true,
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
    //  Constraints
    // ────────────────────────────────────────────────

    // Foreign key to settings (the base setting definition)
    await queryInterface.addConstraint('setting_audit_log', {
      fields: ['setting_id'],
      type: 'foreign key',
      name: 'setting_audit_log_setting_id_fk',
      references: {
        table: 'settings',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // Foreign key to the user who made the change
    await queryInterface.addConstraint('setting_audit_log', {
      fields: ['changed_by'],
      type: 'foreign key',
      name: 'setting_audit_log_changed_by_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    });

    // Optional: audit trail FKs
    await queryInterface.addConstraint('setting_audit_log', {
      fields: ['updated_by'],
      type: 'foreign key',
      name: 'setting_audit_log_updated_by_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
      allowNull: true,
    });

    await queryInterface.addConstraint('setting_audit_log', {
      fields: ['deleted_by'],
      type: 'foreign key',
      name: 'setting_audit_log_deleted_by_fk',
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

    // From model definition – most important lookup
    await queryInterface.addIndex('setting_audit_log', ['setting_id', 'scope', 'scope_id'], {
      name: 'setting_audit_log_setting_scope_idx',
    });

    // Very frequent queries
    await queryInterface.addIndex('setting_audit_log', ['setting_id', 'changed_at'], {
      name: 'setting_audit_log_setting_time_idx',
    });

    await queryInterface.addIndex('setting_audit_log', ['scope', 'scope_id', 'changed_at'], {
      name: 'setting_audit_log_scope_time_idx',
    });

    // Who changed what and when
    await queryInterface.addIndex('setting_audit_log', ['changed_by', 'changed_at'], {
      name: 'setting_audit_log_changed_by_time_idx',
    });

    // For cleanup / retention policies
    await queryInterface.addIndex('setting_audit_log', ['changed_at'], {
      name: 'setting_audit_log_changed_at_idx',
    });

    // Optional – if you want fast lookup by audit code
    // await queryInterface.addIndex('setting_audit_log', ['setting_audit_log_code']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('setting_audit_log');
  },
};
