// apps/core-system/src/models/__tests__/subscription.model.unit.test.js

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

const Subscription = require('../subscription.model');

describe('Subscription Model', () => {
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
    await Subscription.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = Subscription.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('enforces required fields', async () => {
      const requiredFields = [
        'business_id',
        'subscription_plan_uuid',
        'start_date',
        'price_at_subscription',
        'currency_code',
        'created_by',
      ];

      const base = {
        business_id: '11111111-1111-1111-1111-111111111111',
        subscription_plan_uuid: '22222222-2222-2222-2222-222222222222',
        status: 'trialing',
        start_date: '2025-01-01',
        price_at_subscription: 99.99,
        currency_code: 'LKR',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of requiredFields) {
        const data = { ...base };
        delete data[field];
        await expect(Subscription.create(data)).rejects.toThrow();
      }
    });

    it('sets defaults correctly', async () => {
      const instance = await Subscription.create({
        business_id: '33333333-3333-3333-3333-333333333333',
        subscription_plan_uuid: '44444444-4444-4444-4444-444444444444',
        start_date: '2025-03-01',
        price_at_subscription: 199.0,
        currency_code: 'USD',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.status).toBe('trialing');
      expect(instance.auto_renew).toBe(true);
      expect(instance.discount_percentage).toBe(0);
      expect(instance.tax_percentage).toBe(0);
    });

    it('allows optional fields to be null/undefined', async () => {
      const minimal = {
        business_id: '55555555-5555-5555-5555-555555555555',
        subscription_plan_uuid: '66666666-6666-6666-6666-666666666666',
        start_date: '2025-04-01',
        price_at_subscription: 49.99,
        currency_code: 'EUR',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      const instance = await Subscription.create(minimal);

      expect(instance.end_date).toBeUndefined();
      expect(instance.next_billing_date).toBeUndefined();
      expect(instance.cancelled_at).toBeUndefined();
      expect(instance.cancellation_reason).toBeUndefined();
      expect(instance.trial_ends_at).toBeUndefined();
      expect(instance.grace_period_ends_at).toBeUndefined();
      expect(instance.updated_by).toBeUndefined();
      expect(instance.deleted_by).toBeUndefined();
    });

    it('validates status enum', async () => {
      const invalid = Subscription.build({
        business_id: '77777777-7777-7777-7777-777777777777',
        subscription_plan_uuid: '88888888-8888-8888-8888-888888888888',
        start_date: '2025-05-01',
        price_at_subscription: 299.0,
        currency_code: 'GBP',
        status: 'invalid_status', // not in enum
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      await expect(invalid.validate()).rejects.toThrow(/isIn|enum|status/);
    });

    it('has composite index on business_id + subscription_plan_uuid + status', () => {
      const index = Subscription.options.indexes.find((idx) => {
        return (
          Array.isArray(idx.fields) &&
          idx.fields.includes('business_id') &&
          idx.fields.includes('subscription_plan_uuid') &&
          idx.fields.includes('status')
        );
      });

      expect(index).toBeDefined();
    });

    it('auto-generates uuid when not provided', async () => {
      const instance = await Subscription.create({
        business_id: '99999999-9999-9999-9999-999999999999',
        subscription_plan_uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        start_date: '2025-06-01',
        price_at_subscription: 149.99,
        currency_code: 'AUD',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.uuid).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(Subscription.options.paranoid).toBe(true);
      expect(Subscription.options.timestamps).toBe(true);
      expect(Subscription.options.createdAt).toBe('created_at');
      expect(Subscription.options.updatedAt).toBe('updated_at');
      expect(Subscription.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let subscription;

    beforeEach(async () => {
      subscription = await Subscription.create({
        business_id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        subscription_plan_uuid: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
        start_date: '2025-07-01',
        price_at_subscription: 79.99,
        currency_code: 'CAD',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('soft-deletes record (sets deleted_at)', async () => {
      await subscription.destroy();

      const found = await Subscription.findByPk(subscription.uuid);
      expect(found).toBeNull();

      const withDeleted = await Subscription.findByPk(subscription.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records from default queries', async () => {
      await subscription.destroy();

      const all = await Subscription.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await Subscription.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });
});
