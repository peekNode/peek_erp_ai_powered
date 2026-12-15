// apps/core-system/src/models/__tests__/subscription-plan.model.unit.test.js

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

const SubscriptionPlan = require('../subscriptionPlan.model');

describe('SubscriptionPlan Model', () => {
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
    await SubscriptionPlan.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = SubscriptionPlan.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('enforces required fields', async () => {
      const requiredFields = ['name', 'plan_type', 'billing_cycle', 'created_by'];

      const base = {
        name: 'Premium Plan',
        plan_type: 'paid',
        billing_cycle: 'monthly',
        price: 49.99,
        currency_code: 'USD',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of requiredFields) {
        const data = { ...base };
        delete data[field];
        await expect(SubscriptionPlan.create(data)).rejects.toThrow();
      }
    });

    it('sets defaults correctly', async () => {
      const instance = await SubscriptionPlan.create({
        name: 'Basic Plan',
        plan_type: 'free',
        billing_cycle: 'monthly',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.is_active).toBe(true);
      expect(instance.is_public).toBe(true);
      expect(instance.version).toBe(1);
      expect(instance.trial_days).toBe(0);
      expect(instance.grace_period_days).toBe(0);
    });

    it('allows optional fields to be null/undefined', async () => {
      const minimal = {
        name: 'Minimal Plan',
        plan_type: 'trial',
        billing_cycle: 'yearly',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      const instance = await SubscriptionPlan.create(minimal);

      expect(instance.description).toBeUndefined();
      expect(instance.price).toBeUndefined();
      expect(instance.max_users).toBeUndefined();
      expect(instance.max_branches).toBeUndefined();
      expect(instance.max_storage_mb).toBeUndefined();
      expect(instance.feature_config).toBeUndefined();
      expect(instance.updated_by).toBeUndefined();
      expect(instance.deleted_by).toBeUndefined();
      expect(instance.deleted_at).toBeUndefined();
    });

    it('validates plan_type enum', async () => {
      const invalid = SubscriptionPlan.build({
        name: 'Invalid Plan',
        plan_type: 'premium', // not in enum
        billing_cycle: 'monthly',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      await expect(invalid.validate()).rejects.toThrow(/isIn|enum|plan_type/);
    });

    it('validates billing_cycle enum', async () => {
      const invalid = SubscriptionPlan.build({
        name: 'Invalid Cycle Plan',
        plan_type: 'paid',
        billing_cycle: 'quarterly', // not in enum
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      await expect(invalid.validate()).rejects.toThrow(/isIn|enum|billing_cycle/);
    });

    it('has composite index on is_active + plan_type', () => {
      const index = SubscriptionPlan.options.indexes.find((idx) => {
        return (
          Array.isArray(idx.fields) &&
          idx.fields.includes('is_active') &&
          idx.fields.includes('plan_type')
        );
      });

      expect(index).toBeDefined();
    });

    it('auto-generates uuid when not provided', async () => {
      const instance = await SubscriptionPlan.create({
        name: 'Auto UUID Plan',
        plan_type: 'enterprise',
        billing_cycle: 'custom',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.uuid).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(SubscriptionPlan.options.paranoid).toBe(true);
      expect(SubscriptionPlan.options.timestamps).toBe(true);
      expect(SubscriptionPlan.options.createdAt).toBe('created_at');
      expect(SubscriptionPlan.options.updatedAt).toBe('updated_at');
      expect(SubscriptionPlan.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let plan;

    beforeEach(async () => {
      plan = await SubscriptionPlan.create({
        name: 'Soft Delete Test Plan',
        plan_type: 'paid',
        billing_cycle: 'yearly',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('soft-deletes record (sets deleted_at)', async () => {
      await plan.destroy();

      const found = await SubscriptionPlan.findByPk(plan.uuid);
      expect(found).toBeNull();

      const withDeleted = await SubscriptionPlan.findByPk(plan.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records from default queries', async () => {
      await plan.destroy();

      const all = await SubscriptionPlan.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await SubscriptionPlan.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });
});
