'use strict';

jest.mock('../../../models', () => ({
  Business: {
    create: jest.fn(),
    findAndCountAll: jest.fn(),
    findByPk: jest.fn(),
    findOne: jest.fn(),
  },
  Branch: {
    update: jest.fn(),
    destroy: jest.fn(),
  },
}));

const { Business, Branch } = require('../../../models');
const BusinessService = require('./business.service');
const ApiError = require('../../../utils/ApiError');

const mockActor = {
  userUuid: 'actor-uuid-001',
  roleUuids: ['role-uuid-001'],
  roleTypes: ['super_admin'],
  highestRoleType: 'super_admin',
  permissions: new Set(['BUSINESS:BUSINESS:CREATE']),
};

const mockBusiness = {
  uuid: 'biz-uuid-001',
  name: 'Acme Corp',
  business_code: 'BUS-00000001',
  update: jest.fn(),
  reload: jest.fn(),
  destroy: jest.fn(),
  toJSON: jest.fn(() => ({ uuid: 'biz-uuid-001', name: 'Acme Corp' })),
};

beforeEach(() => jest.clearAllMocks());

// ─────────────────────────────────────────────────────────────────────────────
// create
// ─────────────────────────────────────────────────────────────────────────────
describe('BusinessService.create', () => {
  const dto = {
    name: 'Acme Corp',
    legal_name: 'Acme Corporation Ltd',
    default_currency: 'USD',
    financial_year_start: '2024-01-01',
    country: 'US',
    address_line_1: '123 Main St',
    city: 'New York',
  };

  it('creates a business and returns it', async () => {
    Business.create.mockResolvedValue(mockBusiness);
    const result = await BusinessService.create(mockActor, dto);
    expect(Business.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Acme Corp', created_by: 'actor-uuid-001' }),
      { userId: 'actor-uuid-001' },
    );
    expect(result).toBe(mockBusiness);
  });

  it('propagates DB errors', async () => {
    const err = new Error('DB error');
    Business.create.mockRejectedValue(err);
    await expect(BusinessService.create(mockActor, dto)).rejects.toThrow('DB error');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// list
// ─────────────────────────────────────────────────────────────────────────────
describe('BusinessService.list', () => {
  it('returns paginated businesses', async () => {
    Business.findAndCountAll.mockResolvedValue({ count: 1, rows: [mockBusiness] });
    const result = await BusinessService.list(mockActor, { page: 1, limit: 10 });
    expect(result.businesses).toHaveLength(1);
    expect(result.pagination.total).toBe(1);
    expect(result.pagination.page).toBe(1);
    expect(result.pagination.pages).toBe(1);
  });

  it('applies search filter', async () => {
    Business.findAndCountAll.mockResolvedValue({ count: 0, rows: [] });
    await BusinessService.list(mockActor, { search: 'Acme' });
    expect(Business.findAndCountAll).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ [Symbol.for('or')]: expect.anything() }),
      }),
    );
  });

  it('clamps limit to 100', async () => {
    Business.findAndCountAll.mockResolvedValue({ count: 0, rows: [] });
    await BusinessService.list(mockActor, { limit: 9999 });
    expect(Business.findAndCountAll).toHaveBeenCalledWith(expect.objectContaining({ limit: 100 }));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// getOne
// ─────────────────────────────────────────────────────────────────────────────
describe('BusinessService.getOne', () => {
  it('returns a business by uuid', async () => {
    Business.findOne.mockResolvedValue(mockBusiness);
    const result = await BusinessService.getOne('biz-uuid-001');
    expect(result).toBe(mockBusiness);
  });

  it('throws NOT_FOUND when business does not exist', async () => {
    Business.findOne.mockResolvedValue(null);
    await expect(BusinessService.getOne('bad-uuid')).rejects.toMatchObject({
      statusCode: 404,
      errorCode: 'BUSINESS_NOT_FOUND',
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// update
// ─────────────────────────────────────────────────────────────────────────────
describe('BusinessService.update', () => {
  it('updates allowed fields and returns reloaded business', async () => {
    Business.findByPk.mockResolvedValue(mockBusiness);
    mockBusiness.reload.mockResolvedValue({ ...mockBusiness, name: 'Updated Name' });
    mockBusiness.update.mockResolvedValue(true);

    const result = await BusinessService.update(mockActor, 'biz-uuid-001', {
      name: 'Updated Name',
    });
    expect(mockBusiness.update).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Updated Name' }),
      { userId: 'actor-uuid-001' },
    );
    expect(mockBusiness.reload).toHaveBeenCalled();
  });

  it('throws NOT_FOUND when business does not exist', async () => {
    Business.findByPk.mockResolvedValue(null);
    await expect(
      BusinessService.update(mockActor, 'bad-uuid', { name: 'x' }),
    ).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// remove
// ─────────────────────────────────────────────────────────────────────────────
describe('BusinessService.remove', () => {
  it('soft-deletes the business and its branches', async () => {
    Business.findByPk.mockResolvedValue(mockBusiness);
    mockBusiness.update.mockResolvedValue(true);
    mockBusiness.destroy.mockResolvedValue(true);
    Branch.update.mockResolvedValue([1]);
    Branch.destroy.mockResolvedValue(1);

    const result = await BusinessService.remove(mockActor, 'biz-uuid-001');
    expect(Branch.update).toHaveBeenCalledWith(
      { deleted_by: 'actor-uuid-001' },
      { where: { business_uuid: 'biz-uuid-001' } },
    );
    expect(Branch.destroy).toHaveBeenCalled();
    expect(result).toMatchObject({ uuid: 'biz-uuid-001' });
  });

  it('throws NOT_FOUND when business does not exist', async () => {
    Business.findByPk.mockResolvedValue(null);
    await expect(BusinessService.remove(mockActor, 'bad-uuid')).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
