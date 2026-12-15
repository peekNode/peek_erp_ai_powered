// apps/core-system/src/models/__tests__/token.model.unit.test.js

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

const Token = require('../token.model');

describe('Token Model', () => {
  beforeAll(async () => {
    originalQuery = mockSequelize.query.bind(mockSequelize);

    jest.spyOn(mockSequelize, 'query').mockImplementation((sql, options) => {
      if (typeof sql === 'string' && sql.includes("nextval('token_id_seq')")) {
        const fakeValue = Math.floor(Math.random() * 900000) + 1000;
        return Promise.resolve([[{ nextval: fakeValue }]]);
      }
      return originalQuery(sql, options);
    });

    await mockSequelize.sync({ force: false });
  });

  afterAll(async () => {
    await mockSequelize.close();
  });

  beforeEach(async () => {
    await Token.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = Token.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('enforces required fields', async () => {
      const requiredFields = ['token', 'token_type', 'user_id', 'created_by'];

      const base = {
        token: 'raw-secret-token-1234567890',
        token_type: 'access',
        user_id: '11111111-1111-1111-1111-111111111111',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of requiredFields) {
        const data = { ...base };
        delete data[field];
        await expect(Token.create(data)).rejects.toThrow();
      }

      // Optional: verify that omitting token_id still works
      const noId = await Token.create({ ...base });
      expect(noId.token_id).toMatch(/^TOK-\d{8}$/);
    });

    it('allows optional fields to be null/undefined', async () => {
      const minimal = {
        token_id: 'TOK-MINIMAL-000001',
        token: 'minimal-token-value',
        token_type: 'api_key',
        user_id: '22222222-2222-2222-2222-222222222222',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      const instance = await Token.create(minimal);

      expect(instance.name).toBeUndefined();
      expect(instance.description).toBeUndefined();
      expect(instance.scopes).toBeUndefined();
      expect(instance.expires_at).toBeUndefined();
      expect(instance.revoked_at).toBeUndefined();
      expect(instance.last_used_at).toBeUndefined();
      expect(instance.ip_address).toBeUndefined();
      expect(instance.user_agent).toBeUndefined();
      expect(instance.updated_by).toBeUndefined();
      expect(instance.deleted_by).toBeUndefined();
    });

    it('auto-generates token_id when not provided', async () => {
      const instance = await Token.create({
        token: 'raw-token-987654321',
        token_type: 'refresh',
        user_id: '33333333-3333-3333-3333-333333333333',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.token_id).toMatch(/^TOK-\d{8}$/);
    });

    it('hashes token value before create', async () => {
      const rawToken = 'my-super-secret-token-1234567890';
      const instance = await Token.create({
        token: rawToken,
        token_type: 'personal_access',
        user_id: '44444444-4444-4444-4444-444444444444',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.token).not.toBe(rawToken);
      expect(instance.token).toMatch(/^\$2b\$10\$/); // bcrypt format prefix

      const isValid = await Token.verifyToken(rawToken, instance.token);
      expect(isValid).toBe(true);
    });

    it('hashes updated token value if changed', async () => {
      const rawToken1 = 'token-version-1-1234567890';
      const instance = await Token.create({
        token: rawToken1,
        token_type: 'access',
        user_id: '55555555-5555-5555-5555-555555555555',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      const rawToken2 = 'token-version-2-updated-9876543210';
      instance.token = rawToken2;
      await instance.save();

      expect(instance.token).not.toBe(rawToken2);

      const isValid = await Token.verifyToken(rawToken2, instance.token);
      expect(isValid).toBe(true);
    });

    it('validates token_type enum', async () => {
      const invalid = Token.build({
        token_id: 'TOK-INVALID-000001',
        token: 'invalid-token',
        token_type: 'session', // not in enum
        user_id: '66666666-6666-6666-6666-666666666666',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      await expect(invalid.validate()).rejects.toThrow(/isIn|enum|token_type/);
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(Token.options.paranoid).toBe(true);
      expect(Token.options.timestamps).toBe(true);
      expect(Token.options.createdAt).toBe('created_at');
      expect(Token.options.updatedAt).toBe('updated_at');
      expect(Token.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let token;

    beforeEach(async () => {
      token = await Token.create({
        token: 'soft-delete-test-token',
        token_type: 'api_key',
        user_id: '77777777-7777-7777-7777-777777777777',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('soft-deletes record (sets deleted_at)', async () => {
      await token.destroy();

      const found = await Token.findByPk(token.uuid);
      expect(found).toBeNull();

      const withDeleted = await Token.findByPk(token.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records from default queries', async () => {
      await token.destroy();

      const all = await Token.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await Token.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });
});
