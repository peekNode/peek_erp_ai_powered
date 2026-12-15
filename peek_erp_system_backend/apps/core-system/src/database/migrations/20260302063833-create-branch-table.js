'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('branches', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      branch_code: {
        type: Sequelize.STRING(30),
        allowNull: false,
        unique: true,
      },

      business_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },

      branch_type: {
        type: Sequelize.ENUM('main_branch', 'sub_branch', 'warehouse', 'others'),
        allowNull: true,
      },

      is_head_office: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },

      phone: {
        type: Sequelize.STRING(20),
        allowNull: true,
      },

      email: {
        type: Sequelize.STRING(150),
        allowNull: true,
      },

      timezone: {
        type: Sequelize.STRING(50),
        allowNull: true,
      },

      latitude: {
        type: Sequelize.DECIMAL(10, 8),
        allowNull: true,
      },

      longitude: {
        type: Sequelize.DECIMAL(11, 8),
        allowNull: true,
      },

      address_line_1: {
        type: Sequelize.STRING(200),
        allowNull: false,
      },

      address_line_2: {
        type: Sequelize.STRING(200),
        allowNull: true,
      },

      city: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },

      state: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },

      country: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },

      postal_code: {
        type: Sequelize.STRING(20),
        allowNull: true,
      },

      status: {
        type: Sequelize.ENUM('active', 'inactive'),
        allowNull: false,
        defaultValue: 'active',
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
    //  Sequence for branch_code (BRN-00000001, ...)
    // ────────────────────────────────────────────────
    await queryInterface.sequelize.query(`
      CREATE SEQUENCE branch_code_seq
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        CACHE 1;
    `);

    // ────────────────────────────────────────────────
    //  Constraints
    // ────────────────────────────────────────────────

    // Unique constraint on branch_code
    await queryInterface.addConstraint('branches', {
      fields: ['branch_code'],
      type: 'unique',
      name: 'branches_branch_code_unique',
    });

    // Foreign key to business
    await queryInterface.addConstraint('branches', {
      fields: ['business_uuid'],
      type: 'foreign key',
      name: 'branches_business_uuid_fk',
      references: {
        table: 'business',
        field: 'uuid',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    });

    // ────────────────────────────────────────────────
    //  Indexes
    // ────────────────────────────────────────────────

    // Composite index from model definition
    await queryInterface.addIndex('branches', ['business_uuid', 'status'], {
      name: 'branches_business_status_idx',
    });

    // Useful individual indexes
    await queryInterface.addIndex('branches', ['branch_code'], {
      name: 'branches_branch_code_idx',
    });

    await queryInterface.addIndex('branches', ['business_uuid'], {
      name: 'branches_business_uuid_idx',
    });

    await queryInterface.addIndex('branches', ['status'], {
      name: 'branches_status_idx',
    });

    // Good for geo-queries / nearby branches (if you use location-based features)
    // await queryInterface.addIndex('branches', ['latitude', 'longitude']);

    // Optional: frequent lookups
    // await queryInterface.addIndex('branches', ['is_head_office']);
    // await queryInterface.addIndex('branches', ['branch_type']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('branches');

    // Clean up sequence
    await queryInterface.sequelize.query(`
      DROP SEQUENCE IF EXISTS branch_code_seq;
    `);
  },
};
