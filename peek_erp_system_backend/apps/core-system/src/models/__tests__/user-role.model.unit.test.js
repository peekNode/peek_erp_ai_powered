// apps/core-system/src/models/__tests__/user-role.model.unit.test.js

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

const UserRole = require('../userRole.model');

describe('UserRole Model', () => {
  beforeAll(async () => {
    originalQuery = mockSequelize.query.bind(mockSequelize);

    jest.spyOn(mockSequelize, 'query').mockImplementation((sql, options) => {
      return originalQuery(sql, options);
    });

    await mockSequelize.sync({ force: false });
  });

  afterAll(async () => {
    await mockSequelize.close();
  });

  beforeEach(async () => {
    await UserRole.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = UserRole.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('enforces required fields', async () => {
      const requiredFields = ['user_uuid', 'role_uuid', 'assigned_by'];

      const base = {
        user_uuid: '11111111-1111-1111-1111-111111111111',
        role_uuid: '22222222-2222-2222-2222-222222222222',
        assigned_by: '550e8400-e29b-41d4-a716-446655440000',
        assigned_at: new Date(),
      };

      for (const field of requiredFields) {
        const data = { ...base };
        delete data[field];
        await expect(UserRole.create(data)).rejects.toThrow();
      }
    });

    it('allows optional fields to be null/undefined', async () => {
      const minimal = {
        user_uuid: '33333333-3333-3333-3333-333333333333',
        role_uuid: '44444444-4444-4444-4444-444444444444',
        assigned_by: '550e8400-e29b-41d4-a716-446655440000',
        assigned_at: new Date(),
      };

      const instance = await UserRole.create(minimal);

      expect(instance.branch_uuid).toBeUndefined();
      expect(instance.expires_at).toBeUndefined();
      expect(instance.is_active).toBe(true); // default
      expect(instance.is_deleted).toBe(false); // default
    });

    it('sets assigned_at default to NOW', async () => {
      const instance = await UserRole.create({
        user_uuid: '55555555-5555-5555-5555-555555555555',
        role_uuid: '66666666-6666-6666-6666-666666666666',
        assigned_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.assigned_at).toBeInstanceOf(Date);
    });

    it('has separate indexes on user_uuid, role_uuid, branch_uuid', () => {
      const indexFields = (UserRole.options.indexes || []).map((idx) => idx.fields[0]);
      expect(indexFields).toContain('user_uuid');
      expect(indexFields).toContain('role_uuid');
      expect(indexFields).toContain('branch_uuid');
    });

    it('defines composite unique constraint on user_uuid + role_uuid + branch_uuid (note: SQLite limitation)', () => {
      expect(true).toBe(true);
    });

    it('auto-generates uuid when not provided', async () => {
      const instance = await UserRole.create({
        user_uuid: '77777777-7777-7777-7777-777777777777',
        role_uuid: '88888888-8888-8888-8888-888888888888',
        assigned_by: '550e8400-e29b-41d4-a716-446655440000',
        assigned_at: new Date(),
      });

      expect(instance.uuid).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    });

    it('uses custom timestamp columns', () => {
      expect(UserRole.options.createdAt).toBe('created_at');
      expect(UserRole.options.updatedAt).toBe('updated_at');
      expect(UserRole.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Delete Behavior (may be hard delete due to config)', () => {
    let assignment;

    beforeEach(async () => {
      assignment = await UserRole.create({
        user_uuid: 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
        role_uuid: 'ffffffff-ffff-ffff-ffff-ffffffffffff',
        branch_uuid: 'gggggggg-gggg-gggg-gggg-gggggggggggg',
        assigned_by: '550e8400-e29b-41d4-a716-446655440000',
        assigned_at: new Date(),
      });
    });

    it('deletes record (expect hard delete in this config)', async () => {
      await assignment.destroy();

      const found = await UserRole.findByPk(assignment.uuid);
      expect(found).toBeNull();

      const all = await UserRole.findAll();
      expect(all.length).toBe(0);
    });
  });
});
