// apps/core-system/src/models/__tests__/business.model.unit.test.js

const { DataTypes } = require('sequelize');

let mockSequelize;
let originalQuery;

jest.mock('../../config/database', () => {
  const { Sequelize } = require('sequelize');

  mockSequelize = new Sequelize({
    dialect: 'sqlite',
    storage: ':memory:',
    logging: false,
  });

  return { sequelize: mockSequelize };
});

const Business = require('../business.model');

describe('Business Model', () => {
  beforeAll(async () => {
    originalQuery = mockSequelize.query.bind(mockSequelize);

    jest.spyOn(mockSequelize, 'query').mockImplementation((sql, options) => {
      if (typeof sql === 'string' && sql.includes("nextval('business_code_seq')")) {
        const fakeValue = Math.floor(Math.random() * 900000) + 10000;
        return Promise.resolve([[{ nextval: fakeValue }]]);
      }
      return originalQuery(sql, options);
    });

    await mockSequelize.sync({ force: true });
  });

  afterAll(async () => {
    await mockSequelize.close();
  });

  beforeEach(async () => {
    await Business.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = Business.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('has unique constraint on business_code', () => {
      expect(Business.rawAttributes.business_code.unique).toBe(true);
    });

    it('has indexes on business_code and tax_id', () => {
      const indexFields = Business.options.indexes.map((idx) => idx.fields[0]);
      expect(indexFields).toContain('business_code');
      expect(indexFields).toContain('tax_id');
    });

    it('enforces required fields', async () => {
      const requiredFields = [
        'name',
        'legal_name',
        'default_currency',
        'financial_year_start',
        'address_line_1',
        'city',
        'country',
        'created_by',
      ];

      const base = {
        business_code: 'BUS-TEST-00000001', // provide to bypass hook issue
        name: 'Test Corp',
        legal_name: 'Test Corporation Ltd',
        default_currency: 'LKR',
        financial_year_start: '2025-04-01',
        address_line_1: '123 Main St',
        city: 'Colombo',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of requiredFields) {
        const data = { ...base };
        delete data[field];
        await expect(Business.create(data)).rejects.toThrow();
      }
    });

    it('allows optional fields to be undefined when not provided', async () => {
      const minimal = {
        name: 'Minimal Business',
        legal_name: 'Minimal Legal Name',
        default_currency: 'USD',
        financial_year_start: '2025-01-01',
        address_line_1: '456 Test Ave',
        city: 'Kandy',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      const instance = await Business.create(minimal);

      [
        'registration_number',
        'tax_id',
        'logo_url',
        'website',
        'phone',
        'email',
        'address_line_2',
        'state',
        'postal_code',
      ].forEach((field) => {
        expect(instance[field]).toBeUndefined();
      });
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(Business.options.paranoid).toBe(true);
      expect(Business.options.timestamps).toBe(true);
      expect(Business.options.createdAt).toBe('created_at');
      expect(Business.options.updatedAt).toBe('updated_at');
      expect(Business.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Hooks & Business Logic', () => {
    it('auto-generates business_code when not provided', async () => {
      const business = await Business.create({
        name: 'AutoCode Ltd',
        legal_name: 'AutoCode Limited',
        default_currency: 'LKR',
        financial_year_start: '2025-04-01',
        address_line_1: '789 Auto Rd',
        city: 'Galle',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(business.business_code).toMatch(/^BUS-\d{8}$/);
    });

    it('does NOT overwrite business_code when already provided', async () => {
      const business = await Business.create({
        business_code: 'BUS-CUSTOM-XYZ',
        name: 'CustomCode Inc',
        legal_name: 'Custom Code Incorporated',
        default_currency: 'USD',
        financial_year_start: '2025-01-01',
        address_line_1: '101 Custom St',
        city: 'Jaffna',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(business.business_code).toBe('BUS-CUSTOM-XYZ');
    });

    it('generates padded 8-digit business_code', async () => {
      const business = await Business.create({
        name: 'PadTest Corp',
        legal_name: 'Pad Test Corporation',
        default_currency: 'EUR',
        financial_year_start: '2025-07-01',
        address_line_1: '202 Pad Lane',
        city: 'Negombo',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      const numPart = business.business_code.replace('BUS-', '');
      expect(numPart.length).toBe(8);
      expect(/^\d{8}$/.test(numPart)).toBe(true);
    });

    it('auto-generates uuid when not provided', async () => {
      const business = await Business.create({
        name: 'UUIDTest Ltd',
        legal_name: 'UUID Test Limited',
        default_currency: 'GBP',
        financial_year_start: '2025-10-01',
        address_line_1: '303 UUID Blvd',
        city: 'Matara',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(business.uuid).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    });
  });

  describe('Uniqueness Constraints', () => {
    beforeEach(async () => {
      await Business.create({
        business_code: 'BUS-00000123',
        name: 'DuplicateTest',
        legal_name: 'Duplicate Test Ltd',
        default_currency: 'LKR',
        financial_year_start: '2025-04-01',
        address_line_1: '404 Dup Rd',
        city: 'Colombo',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('rejects duplicate business_code', async () => {
      await expect(
        Business.create({
          business_code: 'BUS-00000123',
          name: 'Another Dup',
          legal_name: 'Another Duplicate',
          default_currency: 'USD',
          financial_year_start: '2025-01-01',
          address_line_1: '505 Dup St',
          city: 'Kandy',
          country: 'LK',
          created_by: '550e8400-e29b-41d4-a716-446655440000',
        }),
      ).rejects.toThrow(/(unique|constraint|Validation error)/i);
    });
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let business;

    beforeEach(async () => {
      business = await Business.create({
        business_code: 'BUS-SOFT-DEL-TEST',
        name: 'SoftDeleteTest',
        legal_name: 'Soft Delete Test Ltd',
        default_currency: 'LKR',
        financial_year_start: '2025-04-01',
        address_line_1: '606 Delete Ave',
        city: 'Colombo',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('soft-deletes record (sets deleted_at)', async () => {
      await business.destroy();

      const found = await Business.findByPk(business.uuid);
      expect(found).toBeNull();

      const withDeleted = await Business.findByPk(business.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records by default', async () => {
      await business.destroy();

      const all = await Business.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await Business.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });
});
