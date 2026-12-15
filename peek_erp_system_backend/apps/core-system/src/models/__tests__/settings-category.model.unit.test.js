// apps/core-system/src/models/__tests__/settings-category.model.unit.test.js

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

const SettingsCategory = require('../settingsCategory.model');

describe('SettingsCategory Model', () => {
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
    await SettingsCategory.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = SettingsCategory.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('enforces required fields', async () => {
      const requiredFields = ['name', 'created_by'];

      const base = {
        name: 'General Settings',
        description: 'Core application configurations',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of requiredFields) {
        const data = { ...base };
        delete data[field];
        await expect(SettingsCategory.create(data)).rejects.toThrow();
      }
    });

    it('allows optional fields to be null/undefined', async () => {
      const minimal = {
        name: 'Minimal Category',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      const instance = await SettingsCategory.create(minimal);

      expect(instance.description).toBeUndefined();
      expect(instance.updated_by).toBeUndefined();
      expect(instance.deleted_by).toBeUndefined();
      expect(instance.deleted_at).toBeUndefined();
    });

    it('auto-generates uuid when not provided', async () => {
      const instance = await SettingsCategory.create({
        name: 'Auto UUID Category',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.uuid).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    });

    it('has index on name', () => {
      const index = SettingsCategory.options.indexes.find(
        (idx) => idx.fields && idx.fields.includes('name'),
      );
      expect(index).toBeDefined();
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(SettingsCategory.options.paranoid).toBe(true);
      expect(SettingsCategory.options.timestamps).toBe(true);
      expect(SettingsCategory.options.createdAt).toBe('created_at');
      expect(SettingsCategory.options.updatedAt).toBe('updated_at');
      expect(SettingsCategory.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let category;

    beforeEach(async () => {
      category = await SettingsCategory.create({
        name: 'Soft Delete Test Category',
        description: 'Will be soft deleted',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('soft-deletes record (sets deleted_at)', async () => {
      await category.destroy();

      const found = await SettingsCategory.findByPk(category.uuid);
      expect(found).toBeNull();

      const withDeleted = await SettingsCategory.findByPk(category.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records from default queries', async () => {
      await category.destroy();

      const all = await SettingsCategory.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await SettingsCategory.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });
});
