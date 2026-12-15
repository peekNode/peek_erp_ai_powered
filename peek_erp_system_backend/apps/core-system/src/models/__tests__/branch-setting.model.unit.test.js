// apps/core-system/src/models/__tests__/branch-setting.model.unit.test.js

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

const BranchSetting = require('../branchSetting.model');

describe('BranchSetting Model', () => {
  beforeAll(async () => {
    originalQuery = mockSequelize.query.bind(mockSequelize);
    // No sequence needed for this model → minimal mock
    jest.spyOn(mockSequelize, 'query').mockImplementation((sql, options) => {
      return originalQuery(sql, options);
    });

    await mockSequelize.sync({ force: true });
  });

  afterAll(async () => {
    await mockSequelize.close();
  });

  beforeEach(async () => {
    await BranchSetting.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = BranchSetting.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('has composite unique index on branch_uuid + setting_uuid', () => {
      const uniqueIndex = BranchSetting.options.indexes.find(
        (idx) =>
          idx.unique && idx.fields.includes('branch_uuid') && idx.fields.includes('setting_uuid'),
      );
      expect(uniqueIndex).toBeDefined();
    });

    it('enforces required fields', async () => {
      const requiredFields = ['setting_uuid', 'business_uuid', 'branch_uuid'];

      const base = {
        setting_uuid: '11111111-1111-1111-1111-111111111111',
        business_uuid: '22222222-2222-2222-2222-222222222222',
        branch_uuid: '33333333-3333-3333-3333-333333333333',
        value: 'some-config-value',
        updated_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of requiredFields) {
        const data = { ...base };
        delete data[field];
        await expect(BranchSetting.create(data)).rejects.toThrow();
      }
    });

    it('allows value to be null / undefined', async () => {
      const instance = await BranchSetting.create({
        setting_uuid: '44444444-4444-4444-4444-444444444444',
        business_uuid: '22222222-2222-2222-2222-222222222222',
        branch_uuid: '33333333-3333-3333-3333-333333333333',
        updated_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.value).toBeUndefined(); // or toBeUndefined() — depending on Sequelize behavior
    });

    it('sets version default to 1', async () => {
      const instance = await BranchSetting.create({
        setting_uuid: '55555555-5555-5555-5555-555555555555',
        business_uuid: '22222222-2222-2222-2222-222222222222',
        branch_uuid: '33333333-3333-3333-3333-333333333333',
        value: 'initial-value',
        updated_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.version).toBe(1);
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(BranchSetting.options.paranoid).toBe(true);
      expect(BranchSetting.options.timestamps).toBe(true);
      expect(BranchSetting.options.updatedAt).toBe('updated_at');
      expect(BranchSetting.options.deletedAt).toBe('deleted_at');
      // Note: createdAt is default 'createdAt' since not overridden
    });
  });

  describe('Uniqueness Constraints', () => {
    beforeEach(async () => {
      await BranchSetting.create({
        setting_uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        business_uuid: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        branch_uuid: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
        value: 'original-value',
        updated_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('rejects duplicate (branch_uuid, setting_uuid) combination', async () => {
      await expect(
        BranchSetting.create({
          setting_uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          business_uuid: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
          branch_uuid: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
          value: 'duplicate-value',
          updated_by: '550e8400-e29b-41d4-a716-446655440000',
        }),
      ).rejects.toThrow(/(unique|constraint|Validation error)/i);
    });

    it('allows same setting_uuid with different branch_uuid', async () => {
      const instance = await BranchSetting.create({
        setting_uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        business_uuid: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        branch_uuid: 'dddddddd-dddd-dddd-dddd-dddddddddddd',
        value: 'different-branch-value',
        updated_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.uuid).toBeTruthy();
    });
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let setting;

    beforeEach(async () => {
      setting = await BranchSetting.create({
        setting_uuid: 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
        business_uuid: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        branch_uuid: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
        value: 'to-be-deleted',
        updated_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('soft-deletes record and sets deleted_at', async () => {
      await setting.destroy();

      const found = await BranchSetting.findByPk(setting.uuid);
      expect(found).toBeNull();

      const withDeleted = await BranchSetting.findByPk(setting.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records from default queries', async () => {
      await setting.destroy();

      const all = await BranchSetting.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await BranchSetting.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });
});
