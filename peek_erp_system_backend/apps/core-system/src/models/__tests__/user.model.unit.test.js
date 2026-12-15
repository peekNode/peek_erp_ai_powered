const { DataTypes } = require('sequelize');

let mockSequelize;
let originalQuery;

// Mock the database connection before importing the model
jest.mock('../../config/database', () => {
  const { Sequelize } = require('sequelize');

  mockSequelize = new Sequelize({
    dialect: 'sqlite',
    storage: ':memory:',
    logging: false,
  });

  return { sequelize: mockSequelize };
});

const User = require('../user.model');

describe('User Model', () => {
  beforeAll(async () => {
    // Preserve original query method
    originalQuery = mockSequelize.query.bind(mockSequelize);

    // Mock only the sequence call
    jest.spyOn(mockSequelize, 'query').mockImplementation((sql, options) => {
      if (typeof sql === 'string' && sql.includes("nextval('user_code_seq')")) {
        const fakeValue = Math.floor(Math.random() * 1000000) + 100;
        return Promise.resolve([[{ nextval: fakeValue }]]);
      }
      // Use real query for everything else
      return originalQuery(sql, options);
    });

    await mockSequelize.sync({ force: true });
  });

  afterAll(async () => {
    await mockSequelize.close();
  });

  beforeEach(async () => {
    // Clean everything (including soft-deleted)
    await User.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = User.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
      // Sequelize may wrap UUIDV4 in an object or literal → we accept truthy
    });

    it('has unique constraints on username, email, user_code', () => {
      expect(User.rawAttributes.username.unique).toBe(true);
      expect(User.rawAttributes.email.unique).toBe(true);
      expect(User.rawAttributes.user_code.unique).toBe(true);
    });

    it('validates email format', async () => {
      const user = User.build({
        username: 'testuser',
        email: 'invalid-email',
        first_name: 'Test',
        last_name: 'User',
        account_type: 'internal',
      });

      await expect(user.validate()).rejects.toThrow();
    });

    it('enforces required fields', async () => {
      const base = {
        username: 'reqtest',
        email: 'req@test.com',
        first_name: 'Req',
        last_name: 'Test',
        account_type: 'internal',
      };

      for (const field of ['username', 'email', 'first_name', 'last_name', 'account_type']) {
        const data = { ...base };
        delete data[field];
        await expect(User.create(data)).rejects.toThrow();
      }
    });

    it('rejects invalid account_type value', async () => {
      const invalid = User.build({
        username: 'enumtest',
        email: 'enum@test.com',
        first_name: 'Enum',
        last_name: 'Test',
        account_type: 'invalid-value',
      });

      await expect(invalid.validate()).rejects.toThrow(/Validation error|isIn/);
      // Optional: also check create fails
      await expect(User.create({ ...invalid.dataValues })).rejects.toThrow();
    });

    it('rejects invalid status value on update', async () => {
      const user = await User.create({
        username: 'statusok',
        email: 'statusok@test.com',
        first_name: 'Status',
        last_name: 'Ok',
        account_type: 'internal',
      });

      await expect(user.update({ status: 'invalid-status' })).rejects.toThrow(); // will fail if validate.isIn added
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(User.options.paranoid).toBe(true);
      expect(User.options.timestamps).toBe(true);
      expect(User.options.createdAt).toBe('created_at');
      expect(User.options.updatedAt).toBe('updated_at');
      expect(User.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Hooks & Business Logic', () => {
    it('auto-generates uuid when not provided', async () => {
      const user = await User.create({
        username: 'uuidauto',
        email: 'uuidauto@test.com',
        first_name: 'Uuid',
        last_name: 'Auto',
        account_type: 'internal',
      });
      expect(user.uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    });

    it('generates user_code when not provided', async () => {
      const user = await User.create({
        username: 'codegen',
        email: 'codegen@test.com',
        first_name: 'Code',
        last_name: 'Gen',
        account_type: 'external',
      });

      expect(user.user_code).toMatch(/^USR-\d{8}$/);
    });

    it('does NOT overwrite user_code when already provided', async () => {
      const user = await User.create({
        user_code: 'USR-CUSTOM-ABC123',
        username: 'nocodegen',
        email: 'nocodegen@test.com',
        first_name: 'No',
        last_name: 'Codegen',
        account_type: 'system',
      });

      expect(user.user_code).toBe('USR-CUSTOM-ABC123');
    });

    it('correctly pads sequence numbers to 8 digits', async () => {
      const user = await User.create({
        username: 'padtest',
        email: 'pad@test.com',
        first_name: 'Pad',
        last_name: 'Test',
        account_type: 'internal',
      });

      const numPart = user.user_code.replace('USR-', '');
      expect(numPart).toMatch(/^\d{8}$/);
    });
  });

  describe('Uniqueness Constraints', () => {
    beforeEach(async () => {
      await User.create({
        username: 'dupuser',
        email: 'dup@email.com',
        first_name: 'Dup',
        last_name: 'User',
        account_type: 'internal',
        user_code: 'USR-00000999',
      });
    });

    it('rejects duplicate username', async () => {
      await expect(
        User.create({
          username: 'dupuser',
          email: 'other@email.com',
          first_name: 'Other',
          last_name: 'User',
          account_type: 'external',
          user_code: 'USR-00001000',
        }),
      ).rejects.toThrow(/(unique|constraint|Validation error)/i);
    });

    it('rejects duplicate email', async () => {
      await expect(
        User.create({
          username: 'otheruser',
          email: 'dup@email.com',
          first_name: 'Other',
          last_name: 'User',
          account_type: 'external',
          user_code: 'USR-00001001',
        }),
      ).rejects.toThrow(/(unique|constraint|Validation error)/i);
    });

    it('rejects duplicate user_code', async () => {
      await expect(
        User.create({
          user_code: 'USR-00000999',
          username: 'codecoll',
          email: 'coll@test.com',
          first_name: 'Coll',
          last_name: 'User',
          account_type: 'system',
        }),
      ).rejects.toThrow(/(unique|constraint|Validation error)/i);
    });
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let user;

    beforeEach(async () => {
      user = await User.create({
        username: 'softdel',
        email: 'softdel@test.com',
        first_name: 'Soft',
        last_name: 'Delete',
        account_type: 'internal',
        user_code: 'USR-DELTEST01',
      });
    });

    it('soft-deletes record (sets deleted_at)', async () => {
      await user.destroy();

      const found = await User.findByPk(user.uuid);
      expect(found).toBeNull();

      const withDeleted = await User.findByPk(user.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records by default', async () => {
      await user.destroy();

      const all = await User.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await User.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });
});
