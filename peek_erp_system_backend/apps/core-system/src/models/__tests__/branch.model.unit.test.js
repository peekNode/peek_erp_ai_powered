// apps/core-system/src/models/__tests__/branch.model.unit.test.js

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

const Branch = require('../branch.model');

describe('Branch Model', () => {
  beforeAll(async () => {
    originalQuery = mockSequelize.query.bind(mockSequelize);

    jest.spyOn(mockSequelize, 'query').mockImplementation((sql, options) => {
      if (typeof sql === 'string' && sql.includes("nextval('branch_code_seq')")) {
        const fakeValue = Math.floor(Math.random() * 900000) + 1000;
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
    await Branch.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = Branch.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('has unique constraint on branch_code', () => {
      expect(Branch.rawAttributes.branch_code.unique).toBe(true);
    });

    it('has index on business_uuid + status', () => {
      const index = Branch.options.indexes.find(
        (idx) => idx.fields.includes('business_uuid') && idx.fields.includes('status'),
      );
      expect(index).toBeDefined();
    });

    it('enforces required fields', async () => {
      const required = ['business_uuid', 'name', 'address_line_1', 'city', 'country', 'created_by'];

      const base = {
        branch_code: 'BRN-TEST-REQUIRED', // manual to avoid hook issue in this test
        business_uuid: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Main Branch',
        address_line_1: '123 High Street',
        city: 'Colombo',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of required) {
        const data = { ...base };
        delete data[field];
        await expect(Branch.create(data)).rejects.toThrow();
      }
    });

    it('allows optional fields to be undefined when not provided', async () => {
      const minimal = {
        business_uuid: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Minimal Branch',
        address_line_1: '789 Minimal Rd',
        city: 'Galle',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      const instance = await Branch.create(minimal);

      [
        'branch_type',
        'phone',
        'email',
        'timezone',
        'latitude',
        'longitude',
        'address_line_2',
        'state',
        'postal_code',
      ].forEach((field) => {
        expect(instance[field]).toBeUndefined();
      });

      expect(instance.is_head_office).toBe(false);
      expect(instance.status).toBe('active');
    });

    it('rejects invalid branch_type value', async () => {
      const invalid = Branch.build({
        business_uuid: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Invalid Type',
        address_line_1: '999 Invalid St',
        city: 'Colombo',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
        branch_type: 'invalid-type',
      });

      await expect(invalid.validate()).rejects.toThrow(/Validation error|isIn|enum/);
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(Branch.options.paranoid).toBe(true);
      expect(Branch.options.timestamps).toBe(true);
      expect(Branch.options.createdAt).toBe('created_at');
      expect(Branch.options.updatedAt).toBe('updated_at');
      expect(Branch.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Hooks & Business Logic', () => {
    it('auto-generates branch_code when not provided', async () => {
      const branch = await Branch.create({
        business_uuid: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Auto Branch',
        address_line_1: '101 Auto Lane',
        city: 'Kandy',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(branch.branch_code).toMatch(/^BRN-\d{8}$/);
    });

    it('does NOT overwrite branch_code when provided', async () => {
      const branch = await Branch.create({
        branch_code: 'BRN-CUSTOM-ABC123',
        business_uuid: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Custom Branch',
        address_line_1: '202 Custom Rd',
        city: 'Jaffna',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(branch.branch_code).toBe('BRN-CUSTOM-ABC123');
    });

    it('generates padded 8-digit branch_code', async () => {
      const branch = await Branch.create({
        business_uuid: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Pad Test Branch',
        address_line_1: '303 Pad Blvd',
        city: 'Negombo',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      const numPart = branch.branch_code.replace('BRN-', '');
      expect(numPart.length).toBe(8);
      expect(/^\d{8}$/.test(numPart)).toBe(true);
    });

    it('auto-generates uuid when not provided', async () => {
      const branch = await Branch.create({
        business_uuid: '550e8400-e29b-41d4-a716-446655440000',
        name: 'UUID Branch',
        address_line_1: '404 UUID St',
        city: 'Matara',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(branch.uuid).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    });
  });

  describe('Uniqueness Constraints', () => {
    beforeEach(async () => {
      await Branch.create({
        branch_code: 'BRN-00000123',
        business_uuid: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Duplicate Branch',
        address_line_1: '505 Dup Ave',
        city: 'Colombo',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('rejects duplicate branch_code', async () => {
      await expect(
        Branch.create({
          branch_code: 'BRN-00000123',
          business_uuid: '550e8400-e29b-41d4-a716-446655440000',
          name: 'Another Dup',
          address_line_1: '606 Dup St',
          city: 'Kandy',
          country: 'LK',
          created_by: '550e8400-e29b-41d4-a716-446655440000',
        }),
      ).rejects.toThrow(/(unique|constraint|Validation error)/i);
    });
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let branch;

    beforeEach(async () => {
      branch = await Branch.create({
        branch_code: 'BRN-SOFT-DEL',
        business_uuid: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Soft Delete Branch',
        address_line_1: '707 Delete Rd',
        city: 'Colombo',
        country: 'LK',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('soft-deletes record and sets deleted_at', async () => {
      await branch.destroy();

      const found = await Branch.findByPk(branch.uuid);
      expect(found).toBeNull();

      const withDeleted = await Branch.findByPk(branch.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records from default queries', async () => {
      await branch.destroy();

      const all = await Branch.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await Branch.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });
});
