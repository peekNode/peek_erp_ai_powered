// apps/core-system/src/models/__tests__/permission.model.unit.test.js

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

const Permission = require('../permission.model');

describe('Permission Model', () => {
  beforeAll(async () => {
    originalQuery = mockSequelize.query.bind(mockSequelize);
    jest.spyOn(mockSequelize, 'query').mockImplementation((sql, options) => {
      return originalQuery(sql, options);
    });

    await mockSequelize.sync({ force: true });
  });

  afterAll(async () => {
    await mockSequelize.close();
  });

  beforeEach(async () => {
    await Permission.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = Permission.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('has unique constraint on permission_code', () => {
      expect(Permission.rawAttributes.permission_code.unique).toBe(true);
    });

    it('has composite index on module + resource + action', () => {
      const index = Permission.options.indexes.find(
        (idx) =>
          idx.fields.includes('module') &&
          idx.fields.includes('resource') &&
          idx.fields.includes('action'),
      );
      expect(index).toBeDefined();
    });

    it('has single-field index on permission_code', () => {
      const index = Permission.options.indexes.find(
        (idx) => idx.fields.length === 1 && idx.fields[0] === 'permission_code',
      );
      expect(index).toBeDefined();
    });

    it('enforces required fields', async () => {
      const required = ['permission_code', 'module', 'resource', 'action', 'created_by'];

      const base = {
        permission_code: 'VIEW_USERS',
        module: 'users',
        resource: 'user',
        action: 'read',
        description: 'View user details',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of required) {
        const data = { ...base };
        delete data[field];
        await expect(Permission.create(data)).rejects.toThrow();
      }
    });

    it('allows optional fields to be null/undefined', async () => {
      const minimal = {
        permission_code: 'CREATE_REPORT',
        module: 'reports',
        resource: 'report',
        action: 'create',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      const instance = await Permission.create(minimal);

      expect(instance.description).toBeUndefined();
    });

    it('sets is_active default to true', async () => {
      const instance = await Permission.create({
        permission_code: 'DELETE_POST',
        module: 'posts',
        resource: 'post',
        action: 'delete',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.is_active).toBe(true);
    });

    it('sets created_at automatically (timestamps false, but field present)', async () => {
      const instance = await Permission.create({
        permission_code: 'MANAGE_ROLES',
        module: 'roles',
        resource: 'role',
        action: 'manage',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.created_at).toBeInstanceOf(Date);
    });

    it('does NOT set updated_at automatically (timestamps: false)', () => {
      expect(Permission.options.timestamps).toBe(false);
      expect(Permission.options.updatedAt).toBeUndefined();
    });
  });

  describe('Uniqueness Constraints', () => {
    beforeEach(async () => {
      await Permission.create({
        permission_code: 'EDIT_PROFILE',
        module: 'users',
        resource: 'profile',
        action: 'update',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('rejects duplicate permission_code', async () => {
      await expect(
        Permission.create({
          permission_code: 'EDIT_PROFILE',
          module: 'users',
          resource: 'profile',
          action: 'update',
          created_by: '550e8400-e29b-41d4-a716-446655440000',
        }),
      ).rejects.toThrow(/(unique|constraint|Validation error)/i);
    });
  });

  describe('Soft Delete Behavior (custom implementation)', () => {
    let permission;

    beforeEach(async () => {
      permission = await Permission.create({
        permission_code: 'APPROVE_REQUEST',
        module: 'requests',
        resource: 'request',
        action: 'approve',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('soft-deletes by setting is_deleted=true and deleted_at', async () => {
      // Since this model uses custom soft-delete (not built-in paranoid),
      // we need to test the actual logic your app uses.
      // If you use a beforeDestroy hook or custom destroy method,
      // test that instead.

      // Example assuming you manually set fields on delete:
      await permission.update({
        is_deleted: true,
        deleted_at: new Date(),
        deleted_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      const reloaded = await Permission.findByPk(permission.uuid);
      expect(reloaded.is_deleted).toBe(true);
      expect(reloaded.deleted_at).toBeInstanceOf(Date);
    });

    // If you have a scope that excludes deleted records, test it:
    // it('excludes deleted permissions when using default scope', async () => {
    //   await permission.update({ is_deleted: true, deleted_at: new Date() });
    //   const all = await Permission.findAll();
    //   expect(all.some(p => p.uuid === permission.uuid)).toBe(false);
    // });
  });
});
