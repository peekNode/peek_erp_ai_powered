'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('user_setting', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      setting_id: {
        type: Sequelize.UUID,
        allowNull: false,
        // comment: 'references settings.uuid'
      },

      business_id: {
        type: Sequelize.UUID,
        allowNull: true,
        // comment: 'optional - business-level override context'
      },

      branch_id: {
        type: Sequelize.UUID,
        allowNull: true,
        // comment: 'optional - branch-level override context'
      },

      user_id: {
        type: Sequelize.UUID,
        allowNull: true,
        // comment: 'the user this setting value belongs to'
      },

      value: {
        type: Sequelize.TEXT,
        allowNull: true,
        // note: TEXT is flexible; consider JSONB if values are often structured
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

    // Foreign key to settings (the definition / template)
    await queryInterface.addConstraint('user_setting', {
      fields: ['setting_id'],
      type: 'foreign key',
      name: 'user_setting_setting_id_fk',
      references: {
        table: 'settings',
        field: 'uuid',
      },
      onDelete: 'CASCADE', // if setting is deleted → remove overrides
      onUpdate: 'CASCADE',
    });

    // Optional foreign keys (uncomment / adjust based on your actual tables)
    await queryInterface.addConstraint('user_setting', {
      fields: ['user_id'],
      type: 'foreign key',
      name: 'user_setting_user_id_fk',
      references: {
        table: 'users',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    await queryInterface.addConstraint('user_setting', {
      fields: ['business_id'],
      type: 'foreign key',
      name: 'user_setting_business_id_fk',
      references: {
        table: 'business',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
      allowNull: true,
    });

    await queryInterface.addConstraint('user_setting', {
      fields: ['branch_id'],
      type: 'foreign key',
      name: 'user_setting_branch_id_fk',
      references: {
        table: 'branches',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
      allowNull: true,
    });

    // ────────────────────────────────────────────────
    //  Indexes
    // ────────────────────────────────────────────────

    // Most common lookup: values for a specific user + setting
    await queryInterface.addIndex('user_setting', ['user_id', 'setting_id'], {
      name: 'user_setting_user_setting_idx',
    });

    // Fast lookup by setting (who overrode this setting?)
    await queryInterface.addIndex('user_setting', ['setting_id'], {
      name: 'user_setting_setting_id_idx',
    });

    // When cleaning up / auditing per business or branch
    await queryInterface.addIndex('user_setting', ['business_id'], {
      name: 'user_setting_business_id_idx',
    });

    await queryInterface.addIndex('user_setting', ['branch_id'], {
      name: 'user_setting_branch_id_idx',
    });

    // Very useful composite when checking effective value for a user in context
    await queryInterface.addIndex(
      'user_setting',
      ['user_id', 'business_id', 'branch_id', 'setting_id'],
      {
        name: 'user_setting_context_idx',
        // unique: false   ← not unique, multiple overrides possible in theory
      },
    );

    // Optional – prevent duplicate overrides for the same (user,setting) combination
    // (uncomment if business_id & branch_id should not create different rows for same user+setting)
    /*
    await queryInterface.addConstraint('user_setting', {
      fields: ['user_id', 'setting_id'],
      type: 'unique',
      name: 'user_setting_user_setting_unique',
      where: { business_id: null, branch_id: null },
    });
    */
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('user_setting');
  },
};
