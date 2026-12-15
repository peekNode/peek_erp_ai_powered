'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('business', {
      uuid: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
      },

      business_code: {
        type: Sequelize.STRING(30),
        allowNull: false,
        unique: true,
      },

      name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },

      legal_name: {
        type: Sequelize.STRING(200),
        allowNull: false,
      },

      registration_number: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },

      tax_id: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },

      industry_type: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },

      default_currency: {
        type: Sequelize.STRING(10),
        allowNull: false,
      },

      financial_year_start: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },

      logo_url: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },

      website: {
        type: Sequelize.STRING(150),
        allowNull: true,
      },

      phone: {
        type: Sequelize.STRING(20),
        allowNull: true,
      },

      email: {
        type: Sequelize.STRING(150),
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
    //  Sequence for business_code (BUS-00000001, ...)
    // ────────────────────────────────────────────────
    await queryInterface.sequelize.query(`
      CREATE SEQUENCE business_code_seq
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        CACHE 1;
    `);

    // ────────────────────────────────────────────────
    //  Constraints & Indexes
    // ────────────────────────────────────────────────

    // Unique index on business_code (already implied by unique: true)
    await queryInterface.addConstraint('business', {
      fields: ['business_code'],
      type: 'unique',
      name: 'business_business_code_unique',
    });

    // Index on tax_id (as defined in model)
    await queryInterface.addIndex('business', ['tax_id'], {
      name: 'business_tax_id_idx',
    });

    // Optional – frequently useful indexes
    await queryInterface.addIndex('business', ['default_currency'], {
      name: 'business_default_currency_idx',
    });

    await queryInterface.addIndex('business', ['country', 'city'], {
      name: 'business_country_city_idx',
    });

    // Optional – if you often filter by who created businesses
    // await queryInterface.addIndex('business', ['created_by']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('business');

    // Also clean up the sequence
    await queryInterface.sequelize.query(`
      DROP SEQUENCE IF EXISTS business_code_seq;
    `);
  },
};
