// apps/core-system/src/models/__tests__/card.model.unit.test.js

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

const Card = require('../card.model');

describe('Card Model', () => {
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
    await Card.destroy({ where: {}, force: true, truncate: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema & Attributes', () => {
    it('defines uuid as primary key with UUIDV4 default', () => {
      const attr = Card.rawAttributes.uuid;
      expect(attr.primaryKey).toBe(true);
      expect(attr.allowNull).toBe(false); // should be explicit
      expect(attr.defaultValue).toBeTruthy();
    });

    it('has index on business_id + is_active', () => {
      const index = Card.options.indexes.find(
        (idx) => idx.fields.includes('business_id') && idx.fields.includes('is_active'),
      );
      expect(index).toBeDefined();
    });

    it('enforces required fields', async () => {
      const required = [
        'business_id',
        'card_holder_name',
        'last_four_digits',
        'brand',
        'expiry_month',
        'expiry_year',
        'provider_token',
        'payment_provider',
        'created_by',
      ];

      const base = {
        business_id: '11111111-1111-1111-1111-111111111111',
        card_holder_name: 'John Doe',
        last_four_digits: '4242',
        brand: 'visa',
        expiry_month: 12,
        expiry_year: 2028,
        provider_token: 'tok_visa_fake_token_1234567890',
        payment_provider: 'stripe',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      for (const field of required) {
        const data = { ...base };
        delete data[field];
        await expect(Card.create(data)).rejects.toThrow();
      }
    });

    it('allows billing address fields to be null/undefined', async () => {
      const minimal = {
        business_id: '22222222-2222-2222-2222-222222222222',
        card_holder_name: 'Jane Smith',
        last_four_digits: '5555',
        brand: 'mastercard',
        expiry_month: 6,
        expiry_year: 2027,
        provider_token: 'tok_mastercard_987654321',
        payment_provider: 'stripe',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      };

      const instance = await Card.create(minimal);

      [
        'billing_address_line1',
        'billing_address_line2',
        'billing_city',
        'billing_state',
        'billing_postal_code',
        'billing_country',
      ].forEach((field) => {
        expect(instance[field]).toBeUndefined();
      });
    });

    it('sets defaults correctly', async () => {
      const instance = await Card.create({
        business_id: '33333333-3333-3333-3333-333333333333',
        card_holder_name: 'Default Test',
        last_four_digits: '1111',
        brand: 'amex',
        expiry_month: 9,
        expiry_year: 2029,
        provider_token: 'tok_amex_default',
        payment_provider: 'paypal',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(instance.is_default).toBe(false);
      expect(instance.is_active).toBe(true);
    });

    it('validates brand enum', async () => {
      const invalid = Card.build({
        business_id: '44444444-4444-4444-4444-444444444444',
        card_holder_name: 'Invalid Brand',
        last_four_digits: '9999',
        brand: 'discover', // not in enum
        expiry_month: 3,
        expiry_year: 2026,
        provider_token: 'tok_invalid',
        payment_provider: 'stripe',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      await expect(invalid.validate()).rejects.toThrow(/Validation isIn on brand failed|enum/);
    });

    it('validates payment_provider enum', async () => {
      const invalid = Card.build({
        business_id: '55555555-5555-5555-5555-555555555555',
        card_holder_name: 'Invalid Provider',
        last_four_digits: '0000',
        brand: 'visa',
        expiry_month: 11,
        expiry_year: 2030,
        provider_token: 'tok_provider_invalid',
        payment_provider: 'venmo', // not in enum
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });

      await expect(invalid.validate()).rejects.toThrow(
        /Validation isIn on payment_provider failed|enum/,
      );
    });

    it('sets paranoid & custom timestamp columns', () => {
      expect(Card.options.paranoid).toBe(true);
      expect(Card.options.timestamps).toBe(true);
      expect(Card.options.createdAt).toBe('created_at');
      expect(Card.options.updatedAt).toBe('updated_at');
      expect(Card.options.deletedAt).toBe('deleted_at');
    });
  });

  describe('Uniqueness / Index Constraints', () => {
    // No unique constraint on fields, only index on business_id + is_active
    // If you want uniqueness per business per card (e.g. no duplicate tokens), add later
  });

  describe('Paranoid (Soft Delete) Behavior', () => {
    let card;

    beforeEach(async () => {
      card = await Card.create({
        business_id: '66666666-6666-6666-6666-666666666666',
        card_holder_name: 'Soft Delete Card',
        last_four_digits: '9876',
        brand: 'mastercard',
        expiry_month: 4,
        expiry_year: 2028,
        provider_token: 'tok_soft_delete_123',
        payment_provider: 'stripe',
        created_by: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('soft-deletes record and sets deleted_at', async () => {
      await card.destroy();

      const found = await Card.findByPk(card.uuid);
      expect(found).toBeNull();

      const withDeleted = await Card.findByPk(card.uuid, { paranoid: false });
      expect(withDeleted).not.toBeNull();

      const deletedTime = withDeleted.deletedAt || withDeleted.dataValues.deleted_at;
      expect(deletedTime).not.toBeNull();
      expect(deletedTime instanceof Date).toBe(true);
    });

    it('excludes soft-deleted records from default queries', async () => {
      await card.destroy();

      const all = await Card.findAll();
      expect(all.length).toBe(0);

      const withDeleted = await Card.findAll({ paranoid: false });
      expect(withDeleted.length).toBe(1);
    });
  });
});
