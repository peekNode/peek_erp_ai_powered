// apps/core-system/src/models/__tests__/payment.model.unit.test.js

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

const Payment = require('../payment.model');

describe('Payment Model', () => {
  beforeAll(async () => {
    originalQuery = mockSequelize.query.bind(mockSequelize);
    jest.spyOn(mockSequelize, 'query').mockImplementation((sql, options) => {
      return originalQuery(sql, options);
    });

    await mockSequelize.sync({ force: true });
  });

  afterAll(async () => {
    await mockSequelize.close();
  });

  beforeEach(async () => {
    await Payment.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = Payment.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false);
      expect(attr.defaultValue).toBeTruthy();
    });

    it('has index on subscription_uuid + payment_status + payment_date', () => {
      const index = Payment.options.indexes.find(
        (idx) =>
          idx.fields.includes('subscription_uuid') &&
          idx.fields.includes('payment_status') &&
          idx.fields.includes('payment_date'),
      );
      expect(index).toBeDefined();
    });

    it('enforces required fields', async () => {
      const required = [
        'business_id',
        'subscription_uuid',
        'amount',
        'payment_method',
        'payment_provider',
        'payment_status',
        'payment_date',
        'created_by',
      ];

      const base = {
        business_id: '11111111-1111-1111-1111-111111111111',
        subscription_uuid: '22222222-2222-2222-2222-222222222222',
        amount: 99.99,
        payment_method: 'card',
        payment_provider: 'stripe',
        payment_status: 'succeeded',
        payment_date: new Date(),
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of required) {
        const data = { ...base };
        delete data[field];
        await expect(Payment.create(data)).rejects.toThrow();
      }
    });

    it('allows optional fields to be null/undefined when not provided', async () => {
      const minimal = {
        business_id: '33333333-3333-3333-3333-333333333333',
        subscription_uuid: '44444444-4444-4444-4444-444444444444',
        amount: 49.5,
        payment_method: 'bank_transfer',
        payment_provider: 'paypal',
        payment_status: 'pending',
        payment_date: new Date(),
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      const instance = await Payment.create(minimal);

      // Fields without defaultValue → should be undefined when omitted
      [
        'provider_transaction_id',
        'failure_reason',
        'refunded_at',
        'invoice_number',
        'metadata',
      ].forEach((field) => {
        expect(instance[field]).toBeUndefined();
      });

      // Field with explicit defaultValue → should have the default
      expect(instance.refund_amount).toBe(0);
    });

    it('validates payment_method enum', async () => {
      const invalid = Payment.build({
        business_id: '55555555-5555-5555-5555-555555555555',
        subscription_uuid: '66666666-6666-6666-6666-666666666666',
        amount: 100.0,
        payment_method: 'crypto', // not in enum
        payment_provider: 'stripe',
        payment_status: 'succeeded',
        payment_date: new Date(),
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      await expect(invalid.validate()).rejects.toThrow(/isIn|enum|payment_method/);
    });

    it('validates payment_status enum', async () => {
      const invalid = Payment.build({
        business_id: '77777777-7777-7777-7777-777777777777',
        subscription_uuid: '88888888-8888-8888-8888-888888888888',
        amount: 200.0,
        payment_method: 'card',
        payment_provider: 'internal',
        payment_status: 'disputed', // not in enum
        payment_date: new Date(),
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      await expect(invalid.validate()).rejects.toThrow(/isIn|enum|payment_status/);
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(Payment.options.paranoid).toBe(true);
      expect(Payment.options.timestamps).toBe(true);
      expect(Payment.options.createdAt).toBe('created_at');
      expect(Payment.options.updatedAt).toBe('updated_at');
      expect(Payment.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let payment;

    beforeEach(async () => {
      payment = await Payment.create({
        business_id: '99999999-9999-9999-9999-999999999999',
        subscription_uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        amount: 150.75,
        payment_method: 'wallet',
        payment_provider: 'other',
        payment_status: 'succeeded',
        payment_date: new Date(),
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('soft-deletes record and sets deleted_at', async () => {
      await payment.destroy();

      const found = await Payment.findByPk(payment.uuid);
      expect(found).toBeNull();

      const withDeleted = await Payment.findByPk(payment.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records from default queries', async () => {
      await payment.destroy();

      const all = await Payment.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await Payment.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });

  describe('Business Rules / Edge Cases', () => {
    it('allows refund_amount default 0 and nullable refunded_at', async () => {
      const instance = await Payment.create({
        business_id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        subscription_uuid: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
        amount: 300.0,
        payment_method: 'card',
        payment_provider: 'stripe',
        payment_status: 'succeeded',
        payment_date: new Date(),
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.refund_amount).toBe(0);
      expect(instance.refunded_at).toBeUndefined();
    });
  });
});
