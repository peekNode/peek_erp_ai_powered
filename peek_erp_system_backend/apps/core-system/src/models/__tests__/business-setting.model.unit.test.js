// apps/core-system/src/models/__tests__/business-setting.model.unit.test.js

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

const BusinessSetting = require('../businessSetting.model');

describe('BusinessSetting Model', () => {
  beforeAll(async () => {
    originalQuery = mockSequelize.query.bind(mockSequelize);

    // Minimal mock – no sequence needed for this model
    jest.spyOn(mockSequelize, 'query').mockImplementation((sql, options) => {
      return originalQuery(sql, options);
    });

    await mockSequelize.sync({ force: true });
  });

  afterAll(async () => {
    await mockSequelize.close();
  });

  beforeEach(async () => {
    await BusinessSetting.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = BusinessSetting.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false); // should be explicit in model
      expect(attr.defaultValue).toBeTruthy();
    });

    it('enforces required fields', async () => {
      const requiredFields = ['setting_uuid', 'business_uuid'];

      const base = {
        setting_uuid: '11111111-1111-1111-1111-111111111111',
        business_uuid: '22222222-2222-2222-2222-222222222222',
        value: 'some-setting-value',
        updated_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of requiredFields) {
        const data = { ...base };
        delete data[field];
        await expect(BusinessSetting.create(data)).rejects.toThrow();
      }
    });

    it('allows value to be undefined/null when not provided', async () => {
      const instance = await BusinessSetting.create({
        setting_uuid: '33333333-3333-3333-3333-333333333333',
        business_uuid: '22222222-2222-2222-2222-222222222222',
        updated_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.value).toBeUndefined();
    });

    it('sets version default to 1 on creation', async () => {
      const instance = await BusinessSetting.create({
        setting_uuid: '44444444-4444-4444-4444-444444444444',
        business_uuid: '22222222-2222-2222-2222-222222222222',
        value: 'initial-config',
        updated_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.version).toBe(1);
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(BusinessSetting.options.paranoid).toBe(true);
      expect(BusinessSetting.options.timestamps).toBe(true);
      expect(BusinessSetting.options.updatedAt).toBe('updated_at');
      expect(BusinessSetting.options.deletedAt).toBe('deleted_at');
      // createdAt uses default name since not overridden
    });
  });

  describe('Uniqueness / Index Constraints', () => {
    beforeEach(async () => {
      await BusinessSetting.create({
        setting_uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        business_uuid: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        value: 'original-value',
        updated_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('allows same setting_uuid with different business_uuid', async () => {
      const instance = await BusinessSetting.create({
        setting_uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        business_uuid: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
        value: 'different-business-value',
        updated_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.uuid).toBeTruthy();
    });

    // Note: Model does not have unique constraint → no rejection test
    // If you later add unique index → add rejection test
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let setting;

    beforeEach(async () => {
      setting = await BusinessSetting.create({
        setting_uuid: 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
        business_uuid: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        value: 'to-be-deleted',
        updated_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('soft-deletes record and sets deleted_at', async () => {
      await setting.destroy();

      const found = await BusinessSetting.findByPk(setting.uuid);
      expect(found).toBeNull();

      const withDeleted = await BusinessSetting.findByPk(setting.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records from default queries', async () => {
      await setting.destroy();

      const all = await BusinessSetting.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await BusinessSetting.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });
});
