// apps/core-system/src/models/__tests__/user-security.model.unit.test.js

const { DataTypes } = require('sequelize');
const bcrypt = require('bcrypt');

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

const UserSecurity = require('../userSecurity.model');

describe('UserSecurity Model', () => {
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
    await UserSecurity.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = UserSecurity.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('enforces required fields', async () => {
      const requiredFields = ['user_uuid', 'password_hash', 'created_by'];

      const base = {
        user_uuid: '11111111-1111-1111-1111-111111111111',
        password_hash: 'plainpassword123',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of requiredFields) {
        const data = { ...base };
        delete data[field];
        await expect(UserSecurity.create(data)).rejects.toThrow();
      }
    });

    it('allows optional fields to be null/undefined', async () => {
      const minimal = {
        user_uuid: '22222222-2222-2222-2222-222222222222',
        password_hash: 'plainpassword456',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      const instance = await UserSecurity.create(minimal);

      expect(instance.pin_hash).toBeUndefined();
      expect(instance.password_changed_at).toBeUndefined();
      expect(instance.two_factor_enabled).toBe(false);
      expect(instance.two_factor_secret).toBeUndefined();
      expect(instance.two_factor_recovery_codes).toBeUndefined();
      expect(instance.last_failed_login_attempt).toBeUndefined();
      expect(instance.failed_login_count).toBe(0);
      expect(instance.lockout_until).toBeUndefined();
      expect(instance.last_login_at).toBeUndefined();
      expect(instance.last_logout_at).toBeUndefined();
      expect(instance.last_password_changed_at).toBeUndefined();
      expect(instance.password_change_required).toBe(false);
      expect(instance.updated_by).toBeUndefined();
      expect(instance.deleted_by).toBeUndefined();
    });

    // NOTE: The beforeCreate / beforeUpdate auto-hashing hooks were intentionally removed
    // to fix a double-hashing bug. Hashing is now the responsibility of PasswordService
    // (called explicitly in the service layer before UserSecurity.create / .update).
    // These tests verify the model stores values as provided.

    it('stores password_hash exactly as provided (no auto-hashing on create)', async () => {
      const alreadyHashed = await bcrypt.hash('securePass123!@#', 12);
      const instance = await UserSecurity.create({
        user_uuid: '33333333-3333-3333-3333-333333333333',
        password_hash: alreadyHashed,
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      // Model must NOT re-hash — it stores what was given
      expect(instance.password_hash).toBe(alreadyHashed);
      expect(instance.password_hash).toMatch(/^\$2[aby]\$\d{2}\$/);

      const isValid = await UserSecurity.verifyPassword('securePass123!@#', instance.password_hash);
      expect(isValid).toBe(true);
    });

    it('stores password_hash exactly as provided on update (no auto-hashing)', async () => {
      const hash1 = await bcrypt.hash('oldPass456', 12);
      const instance = await UserSecurity.create({
        user_uuid: '44444444-4444-4444-4444-444444444444',
        password_hash: hash1,
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      const hash2 = await bcrypt.hash('newPass789!@#', 12);
      instance.password_hash = hash2;
      await instance.save();

      // Still the same hash2 — model must NOT re-hash on update
      expect(instance.password_hash).toBe(hash2);

      const isValid = await UserSecurity.verifyPassword('newPass789!@#', instance.password_hash);
      expect(isValid).toBe(true);
    });

    it('preserves password_hash when other fields are updated', async () => {
      const plain = 'unchangedPass000';
      const preHashed = await bcrypt.hash(plain, 12);
      const instance = await UserSecurity.create({
        user_uuid: '55555555-5555-5555-5555-555555555555',
        password_hash: preHashed,
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      // Update a non-password field
      instance.password_change_required = true;
      await instance.save();

      // password_hash must be unchanged and still verifiable
      expect(instance.password_hash).toBe(preHashed);
      const isValid = await UserSecurity.verifyPassword(plain, instance.password_hash);
      expect(isValid).toBe(true);
    });

    it('uses custom timestamp columns', () => {
      expect(UserSecurity.options.timestamps).toBe(true);
      expect(UserSecurity.options.createdAt).toBe('created_at');
      expect(UserSecurity.options.updatedAt).toBe('updated_at');
      expect(UserSecurity.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Delete Behavior (may be hard delete due to config)', () => {
    let security;

    beforeEach(async () => {
      security = await UserSecurity.create({
        user_uuid: '77777777-7777-7777-7777-777777777777',
        password_hash: 'plainPassForTest',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('deletes record (expect hard delete in this config)', async () => {
      await security.destroy();

      const found = await UserSecurity.findByPk(security.uuid);
      expect(found).toBeNull();

      const all = await UserSecurity.findAll();
      expect(all.length).toBe(0);
    });
  });

  describe('Static Helpers', () => {
    it('hashPassword produces valid bcrypt hash', async () => {
      const plain = 'testPassword789!@#';
      const hashed = await UserSecurity.hashPassword(plain);

      expect(hashed).not.toBe(plain);
      expect(hashed).toMatch(/^\$2[aby]\$\d{2}\$/);

      const match = await UserSecurity.verifyPassword(plain, hashed);
      expect(match).toBe(true);
    });
  });
});
