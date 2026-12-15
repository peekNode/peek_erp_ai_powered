// apps/core-system/src/models/__tests__/user-setting.model.unit.test.js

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

const UserSetting = require('../userSetting.model');

describe('UserSetting Model', () => {
  beforeAll(async () => {
    originalQuery = mockSequelize.query.bind(mockSequelize);

    jest.spyOn(mockSequelize, 'query').mockImplementation((sql, options) => {
      return originalQuery(sql, options);
    });

    // Use force: false to avoid any potential SQLite index issues
    await mockSequelize.sync({ force: false });
  });

  afterAll(async () => {
    await mockSequelize.close();
  });

  beforeEach(async () => {
    await UserSetting.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = UserSetting.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('enforces required fields', async () => {
      const requiredFields = ['setting_uuid'];

      const base = {
        setting_uuid: '11111111-1111-1111-1111-111111111111',
        user_uuid: '22222222-2222-2222-2222-222222222222',
        value: 'some-user-value',
      };

      for (const field of requiredFields) {
        const data = { ...base };
        delete data[field];
        await expect(UserSetting.create(data)).rejects.toThrow();
      }
    });

    it('allows optional fields to be null/undefined', async () => {
      const minimal = {
        setting_uuid: '33333333-3333-3333-3333-333333333333',
        user_uuid: '44444444-4444-4444-4444-444444444444',
        value: 'test-value',
      };

      const instance = await UserSetting.create(minimal);

      expect(instance.business_uuid == null).toBe(true);
      expect(instance.branch_uuid == null).toBe(true);
    });

    it('has index on user_id + setting_id', () => {
      const index = UserSetting.options.indexes.find((idx) => {
        return (
          Array.isArray(idx.fields) &&
          idx.fields.includes('user_id') &&
          idx.fields.includes('setting_id')
        );
      });

      expect(index).toBeDefined();
    });

    it('auto-generates uuid when not provided', async () => {
      const instance = await UserSetting.create({
        setting_uuid: '55555555-5555-5555-5555-555555555555',
        user_uuid: '66666666-6666-6666-6666-666666666666',
        value: 'auto-uuid-test',
      });

      expect(instance.uuid).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(UserSetting.options.paranoid).toBe(true);
      expect(UserSetting.options.timestamps).toBe(true);
      expect(UserSetting.options.createdAt).toBe('created_at');
      expect(UserSetting.options.updatedAt).toBe('updated_at');
      expect(UserSetting.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let setting;

    beforeEach(async () => {
      setting = await UserSetting.create({
        setting_uuid: '77777777-7777-7777-7777-777777777777',
        user_uuid: '88888888-8888-8888-8888-888888888888',
        value: 'soft-delete-test-value',
      });
    });

    it('soft-deletes record (sets deleted_at)', async () => {
      await setting.destroy();

      const found = await UserSetting.findByPk(setting.uuid);
      expect(found).toBeNull();

      const withDeleted = await UserSetting.findByPk(setting.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records from default queries', async () => {
      await setting.destroy();

      const all = await UserSetting.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await UserSetting.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });
});
