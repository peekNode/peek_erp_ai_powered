// apps/core-system/src/models/__tests__/setting.model.unit.test.js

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

const Setting = require('../settings.model');

describe('Setting Model', () => {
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
    await Setting.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = Setting.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('enforces required fields', async () => {
      const requiredFields = ['category_uuid', 'key', 'data_type', 'created_by'];

      const base = {
        category_uuid: '11111111-1111-1111-1111-111111111111',
        key: 'notification_enabled',
        data_type: 'boolean',
        default_value: 'true',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of requiredFields) {
        const data = { ...base };
        delete data[field];
        await expect(Setting.create(data)).rejects.toThrow();
      }
    });

    it('allows optional fields to be null/undefined', async () => {
      const minimal = {
        category_uuid: '22222222-2222-2222-2222-222222222222',
        key: 'max_users',
        data_type: 'integer',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      const instance = await Setting.create(minimal);

      expect(instance.label).toBeUndefined();
      expect(instance.default_value).toBeUndefined();
      expect(instance.validation_rules).toBeUndefined();
      expect(instance.is_user_level).toBe(false); // default
      expect(instance.is_business_level).toBe(false); // default
      expect(instance.is_branch_level).toBe(false); // default
      expect(instance.is_secret).toBe(false); // default
      expect(instance.is_system).toBe(false); // default
      expect(instance.updated_by).toBeUndefined();
    });

    it('has composite unique index on category_uuid + key', () => {
      const index = Setting.options.indexes.find((idx) => {
        return (
          idx.unique === true &&
          Array.isArray(idx.fields) &&
          idx.fields.includes('category_uuid') &&
          idx.fields.includes('key')
        );
      });

      expect(index).toBeDefined();
    });

    it('rejects duplicate (category_uuid + key) combination', async () => {
      await Setting.create({
        category_uuid: '33333333-3333-3333-3333-333333333333',
        key: 'theme_color',
        data_type: 'string',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      await expect(
        Setting.create({
          category_uuid: '33333333-3333-3333-3333-333333333333',
          key: 'theme_color',
          data_type: 'string',
          created_by: '550e8400-e29b-41d4-a716-446655440000',
        }),
      ).rejects.toThrow(/(unique|constraint|Validation error)/i);
    });

    it('allows same key with different category_uuid', async () => {
      await Setting.create({
        category_uuid: '44444444-4444-4444-4444-444444444444',
        key: 'notification_enabled',
        data_type: 'boolean',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      const instance = await Setting.create({
        category_uuid: '55555555-5555-5555-5555-555555555555',
        key: 'notification_enabled',
        data_type: 'boolean',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.uuid).toBeTruthy();
    });

    it('auto-generates uuid when not provided', async () => {
      const instance = await Setting.create({
        category_uuid: '66666666-6666-6666-6666-666666666666',
        key: 'max_file_size',
        data_type: 'integer',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.uuid).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(Setting.options.paranoid).toBe(true);
      expect(Setting.options.timestamps).toBe(true);
      expect(Setting.options.createdAt).toBe('created_at');
      expect(Setting.options.updatedAt).toBe('updated_at');
      expect(Setting.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let setting;

    beforeEach(async () => {
      setting = await Setting.create({
        category_uuid: '77777777-7777-7777-7777-777777777777',
        key: 'currency_format',
        data_type: 'string',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('soft-deletes record (sets deleted_at)', async () => {
      await setting.destroy();

      const found = await Setting.findByPk(setting.uuid);
      expect(found).toBeNull();

      const withDeleted = await Setting.findByPk(setting.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records from default queries', async () => {
      await setting.destroy();

      const all = await Setting.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await Setting.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });
});
