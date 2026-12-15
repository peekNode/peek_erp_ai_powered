// apps/core-system/src/models/__tests__/role.model.unit.test.js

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

const Role = require('../role.model');

describe('Role Model', () => {
  beforeAll(async () => {
    originalQuery = mockSequelize.query.bind(mockSequelize);

    jest.spyOn(mockSequelize, 'query').mockImplementation((sql, options) => {
      if (typeof sql === 'string' && sql.includes("nextval('role_code_seq')")) {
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
    await Role.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = Role.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('has unique constraint on role_code', () => {
      expect(Role.rawAttributes.role_code.unique).toBe(true);
    });

    it('has indexes on role_code and is_active', () => {
      const indexFields = Role.options.indexes.map((idx) => idx.fields[0]);
      expect(indexFields).toContain('role_code');
      expect(indexFields).toContain('is_active');
    });

    it('enforces required fields', async () => {
      const requiredFields = [
        // 'role_code',
        'name',
        'role_type',
        'created_by',
      ];

      const base = {
        role_code: 'ROLE-TEST-000001', // manual for this test
        name: 'Test Role',
        role_type: 'custom',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of requiredFields) {
        const data = { ...base };
        delete data[field];
        await expect(Role.create(data)).rejects.toThrow();
      }
    });

    it('allows optional fields to be undefined/null', async () => {
      const minimal = {
        name: 'Minimal Role',
        role_type: 'custom',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      const instance = await Role.create(minimal);

      expect(instance.description).toBeUndefined();
      expect(instance.priority).toBeUndefined();
      expect(instance.updated_by).toBeUndefined();
    });

    it('sets is_active default to true', async () => {
      const instance = await Role.create({
        name: 'Default Active Role',
        role_type: 'admin',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.is_active).toBe(true);
    });

    it('validates role_type enum', async () => {
      const invalid = Role.build({
        name: 'Invalid Type Role',
        role_type: 'superuser', // not in enum
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      await expect(invalid.validate()).rejects.toThrow(/isIn|enum|role_type/);
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(Role.options.paranoid).toBe(true);
      expect(Role.options.timestamps).toBe(true);
      expect(Role.options.createdAt).toBe('created_at');
      expect(Role.options.updatedAt).toBe('updated_at');
      expect(Role.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Hooks & Business Logic', () => {
    it('auto-generates role_code when not provided', async () => {
      const role = await Role.create({
        name: 'Auto Generated Role',
        role_type: 'branch_manager',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(role.role_code).toMatch(/^ROLE-\d{8}$/);
    });

    it('does NOT overwrite role_code when already provided', async () => {
      const role = await Role.create({
        role_code: 'ROLE-CUSTOM-TEST123',
        name: 'Custom Code Role',
        role_type: 'owner',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(role.role_code).toBe('ROLE-CUSTOM-TEST123');
    });

    it('generates padded 8-digit role_code', async () => {
      const role = await Role.create({
        name: 'Padded Code Role',
        role_type: 'admin',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      const numPart = role.role_code.replace('ROLE-', '');
      expect(numPart.length).toBe(8);
      expect(/^\d{8}$/.test(numPart)).toBe(true);
    });

    it('auto-generates uuid when not provided', async () => {
      const role = await Role.create({
        name: 'UUID Test Role',
        role_type: 'system',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(role.uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    });
  });

  describe('Uniqueness Constraints', () => {
    beforeEach(async () => {
      await Role.create({
        role_code: 'ROLE-00000123',
        name: 'Duplicate Test Role',
        role_type: 'super_admin',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('rejects duplicate role_code', async () => {
      await expect(
        Role.create({
          role_code: 'ROLE-00000123',
          name: 'Another Duplicate Role',
          role_type: 'admin',
          created_by: '550e8400-e29b-41d4-a716-446655440000',
        }),
      ).rejects.toThrow(/(unique|constraint|Validation error)/i);
    });
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let role;

    beforeEach(async () => {
      role = await Role.create({
        role_code: 'ROLE-SOFT-DEL',
        name: 'Soft Delete Role',
        role_type: 'custom',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('soft-deletes record (sets deleted_at)', async () => {
      await role.destroy();

      const found = await Role.findByPk(role.uuid);
      expect(found).toBeNull();

      const withDeleted = await Role.findByPk(role.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records by default', async () => {
      await role.destroy();

      const all = await Role.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await Role.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });
});
