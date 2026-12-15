// apps/core-system/src/models/__tests__/setting-audit-log.model.unit.test.js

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

const SettingAuditLog = require('../settingAuditLog.model');

describe('SettingAuditLog Model', () => {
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
    await SettingAuditLog.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = SettingAuditLog.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('enforces required fields', async () => {
      const requiredFields = ['rowId', 'setting_uuid', 'scope', 'scope_id', 'changed_by'];

      const base = {
        uuid: '11111111-1111-1111-1111-111111111111',
        rowId: '11111111-1111-1111-1111-111111111111',
        setting_uuid: '22222222-2222-2222-2222-222222222222',
        scope: 'branch',
        scope_id: '33333333-3333-3333-3333-333333333333',
        old_value: '{"enabled": true}',
        new_value: '{"enabled": false}',
        changed_by: '550e8400-e29b-41d4-a716-446655440000',
        changed_at: new Date(),
      };

      for (const field of requiredFields) {
        const data = { ...base };
        delete data[field];
        await expect(SettingAuditLog.create(data)).rejects.toThrow();
      }
    });

    it('allows optional fields to be null/undefined', async () => {
      const minimal = {
        uuid: '44444444-4444-4444-4444-444444444444',
        rowId: '44444444-4444-4444-4444-444444444444',
        setting_uuid: '55555555-5555-5555-5555-555555555555',
        scope: 'global',
        scope_id: '66666666-6666-6666-6666-666666666666',
        changed_by: '550e8400-e29b-41d4-a716-446655440000',
        changed_at: new Date(),
      };

      const instance = await SettingAuditLog.create(minimal);

      expect(instance.old_value).toBeUndefined();
      expect(instance.new_value).toBeUndefined();
      expect(instance.setting_audit_log_code).toBeUndefined();
      expect(instance.updated_at).toBeUndefined();
      expect(instance.updated_by).toBeUndefined();
      expect(instance.deleted_at).toBeUndefined();
      expect(instance.deleted_by).toBeUndefined();
    });

    it('sets changed_at default to NOW', async () => {
      const instance = await SettingAuditLog.create({
        uuid: '66666666-6666-6666-6666-666666666666',
        rowId: '66666666-6666-6666-6666-666666666666',
        setting_uuid: '77777777-7777-7777-7777-777777777777',
        scope: 'user',
        scope_id: '88888888-8888-8888-8888-888888888888',
        changed_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.changed_at).toBeInstanceOf(Date);
    });

    it('has index on setting_id + changed_by', () => {
      const index = SettingAuditLog.options.indexes.find((idx) => {
        return (
          Array.isArray(idx.fields) &&
          idx.fields.includes('setting_id') &&
          idx.fields.includes('changed_by')
        );
      });

      expect(index).toBeDefined();
    });

    it('uses custom timestamps (timestamps: false)', () => {
      expect(SettingAuditLog.options.timestamps).toBe(false);
      expect(SettingAuditLog.options.createdAt).toBeUndefined();
      expect(SettingAuditLog.options.updatedAt).toBeUndefined();
    });
  });

  describe('Delete Behavior (timestamps: false → hard delete)', () => {
    let logEntry;

    beforeEach(async () => {
      logEntry = await SettingAuditLog.create({
        uuid: '99999999-9999-9999-9999-999999999999',
        rowId: '99999999-9999-9999-9999-999999999999',
        setting_uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        scope: 'branch',
        scope_id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        old_value: '{"active": true}',
        new_value: '{"active": false}',
        changed_by: '550e8400-e29b-41d4-a716-446655440000',
        changed_at: new Date(),
      });
    });

    it('performs hard delete (record is gone)', async () => {
      await logEntry.destroy();

      const found = await SettingAuditLog.findByPk(logEntry.uuid);
      expect(found).toBeNull();

      const all = await SettingAuditLog.findAll();
      expect(all.length).toBe(0);
    });
  });
});
