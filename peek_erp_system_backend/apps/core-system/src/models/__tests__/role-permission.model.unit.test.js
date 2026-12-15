// apps/core-system/src/models/__tests__/role-permission.model.unit.test.js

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

const RolePermission = require('../rolePermission.model');

describe('RolePermission Model', () => {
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
    await RolePermission.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = RolePermission.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('enforces required fields', async () => {
      const requiredFields = ['role_uuid', 'permission_uuid', 'created_by'];

      const base = {
        role_uuid: '11111111-1111-1111-1111-111111111111',
        permission_uuid: '22222222-2222-2222-2222-222222222222',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of requiredFields) {
        const data = { ...base };
        delete data[field];
        await expect(RolePermission.create(data)).rejects.toThrow();
      }
    });

    it('has composite unique constraint on role_uuid + permission_uuid', () => {
      const uniqueIndex = RolePermission.options.indexes.find(
        (idx) =>
          idx.unique === true &&
          idx.fields.includes('role_uuid') &&
          idx.fields.includes('permission_uuid'),
      );
      expect(uniqueIndex).toBeDefined();
    });

    it('has separate indexes on role_uuid and permission_uuid', () => {
      const indexFields = RolePermission.options.indexes.map((idx) => idx.fields[0]);
      expect(indexFields).toContain('role_uuid');
      expect(indexFields).toContain('permission_uuid');
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(RolePermission.options.paranoid).toBe(true);
      expect(RolePermission.options.timestamps).toBe(true);
      expect(RolePermission.options.createdAt).toBe('created_at');
      expect(RolePermission.options.updatedAt).toBe('updated_at');
      expect(RolePermission.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Uniqueness Constraints', () => {
    beforeEach(async () => {
      await RolePermission.create({
        role_uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        permission_uuid: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('rejects duplicate (role_uuid + permission_uuid) combination', async () => {
      await expect(
        RolePermission.create({
          role_uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          permission_uuid: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
          created_by: '550e8400-e29b-41d4-a716-446655440000',
        }),
      ).rejects.toThrow(/(unique|constraint|Validation error)/i);
    });

    it('allows same permission_uuid with different role_uuid', async () => {
      const instance = await RolePermission.create({
        role_uuid: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
        permission_uuid: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.uuid).toBeTruthy();
    });

    it('allows same role_uuid with different permission_uuid', async () => {
      const instance = await RolePermission.create({
        role_uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        permission_uuid: 'dddddddd-dddd-dddd-dddd-dddddddddddd',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.uuid).toBeTruthy();
    });
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let link;

    beforeEach(async () => {
      link = await RolePermission.create({
        role_uuid: 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
        permission_uuid: 'ffffffff-ffff-ffff-ffff-ffffffffffff',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('soft-deletes record (sets deleted_at)', async () => {
      await link.destroy();

      const found = await RolePermission.findByPk(link.uuid);
      expect(found).toBeNull();

      const withDeleted = await RolePermission.findByPk(link.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records from default queries', async () => {
      await link.destroy();

      const all = await RolePermission.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await RolePermission.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });
});
