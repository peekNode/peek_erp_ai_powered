'use strict';

jest.mock('../../../models', () => ({
  Branch: {
    create: jest.fn(),
    findAndCountAll: jest.fn(),
    findByPk: jest.fn(),
    findOne: jest.fn(),
    destroy: jest.fn(),
  },
  Business: {
    findByPk: jest.fn(),
  },
}));

jest.mock('../../subscription/services/subscriptionAccess.service', () => ({ assertRoomForBranch: jest.fn() }));

const { Branch, Business } = require('../../../models');
const BranchService = require('./branch.service');

const mockActor = {
  userUuid: 'actor-uuid-001',
  roleUuids: ['role-uuid-001'],
  roleTypes: ['super_admin'],
  highestRoleType: 'super_admin',
  permissions: new Set(['BRANCH:BRANCH:CREATE']),
};

const mockBusiness = { uuid: 'biz-uuid-001', name: 'Acme Corp' };
const mockBranch = {
  uuid: 'brn-uuid-001',
  business_uuid: 'biz-uuid-001',
  name: 'Main Branch',
  is_head_office: false,
  update: jest.fn(),
  reload: jest.fn(),
  destroy: jest.fn(),
};

beforeEach(() => jest.clearAllMocks());

// ─────────────────────────────────────────────────────────────────────────────
// create
// ─────────────────────────────────────────────────────────────────────────────
describe('BranchService.create', () => {
  const dto = {
    business_uuid: 'biz-uuid-001',
    name: 'Main Branch',
    address_line_1: '123 First St',
    city: 'Dublin',
    country: 'IE',
  };

  it('creates a branch successfully', async () => {
    Business.findByPk.mockResolvedValue(mockBusiness);
    Branch.findOne.mockResolvedValue(null); // no existing head office
    Branch.create.mockResolvedValue(mockBranch);

    const result = await BranchService.create(mockActor, dto);
    expect(Business.findByPk).toHaveBeenCalledWith('biz-uuid-001');
    expect(Branch.create).toHaveBeenCalled();
    expect(result).toBe(mockBranch);
  });

  it('throws NOT_FOUND when business does not exist', async () => {
    Business.findByPk.mockResolvedValue(null);
    await expect(BranchService.create(mockActor, dto)).rejects.toMatchObject({
      statusCode: 404,
      errorCode: 'BUSINESS_NOT_FOUND',
    });
  });

  it('throws CONFLICT when head office already exists', async () => {
    Business.findByPk.mockResolvedValue(mockBusiness);
    Branch.findOne.mockResolvedValue({ ...mockBranch, is_head_office: true });
    await expect(
      BranchService.create(mockActor, { ...dto, is_head_office: true }),
    ).rejects.toMatchObject({
      statusCode: 409,
      errorCode: 'DUPLICATE_HEAD_OFFICE',
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// list
// ─────────────────────────────────────────────────────────────────────────────
describe('BranchService.list', () => {
  it('returns paginated branches', async () => {
    Branch.findAndCountAll.mockResolvedValue({ count: 1, rows: [mockBranch] });
    const result = await BranchService.list({ page: 1, limit: 5 });
    expect(result.branches).toHaveLength(1);
    expect(result.pagination.total).toBe(1);
  });

  it('filters by business_uuid', async () => {
    Branch.findAndCountAll.mockResolvedValue({ count: 0, rows: [] });
    await BranchService.list({ business_uuid: 'biz-uuid-001' });
    expect(Branch.findAndCountAll).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ business_uuid: 'biz-uuid-001' }),
      }),
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// getOne
// ─────────────────────────────────────────────────────────────────────────────
describe('BranchService.getOne', () => {
  it('returns a branch by uuid', async () => {
    Branch.findOne.mockResolvedValue(mockBranch);
    const result = await BranchService.getOne('brn-uuid-001');
    expect(result).toBe(mockBranch);
  });

  it('throws NOT_FOUND when branch does not exist', async () => {
    Branch.findOne.mockResolvedValue(null);
    await expect(BranchService.getOne('bad-uuid')).rejects.toMatchObject({
      statusCode: 404,
      errorCode: 'BRANCH_NOT_FOUND',
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// update
// ─────────────────────────────────────────────────────────────────────────────
describe('BranchService.update', () => {
  it('updates a branch successfully', async () => {
    Branch.findByPk.mockResolvedValue(mockBranch);
    mockBranch.update.mockResolvedValue(true);
    mockBranch.reload.mockResolvedValue({ ...mockBranch, name: 'Updated Branch' });

    const result = await BranchService.update(mockActor, 'brn-uuid-001', {
      name: 'Updated Branch',
    });
    expect(mockBranch.update).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Updated Branch' }),
      { userId: 'actor-uuid-001' },
    );
  });

  it('throws CONFLICT when setting head office if one already exists', async () => {
    const nonHeadBranch = {
      ...mockBranch,
      is_head_office: false,
      update: jest.fn(),
      reload: jest.fn(),
    };
    Branch.findByPk.mockResolvedValue(nonHeadBranch);
    Branch.findOne.mockResolvedValue({ uuid: 'other-head', is_head_office: true });

    await expect(
      BranchService.update(mockActor, 'brn-uuid-001', { is_head_office: true }),
    ).rejects.toMatchObject({ statusCode: 409, errorCode: 'DUPLICATE_HEAD_OFFICE' });
  });

  it('throws NOT_FOUND when branch does not exist', async () => {
    Branch.findByPk.mockResolvedValue(null);
    await expect(BranchService.update(mockActor, 'bad-uuid', { name: 'x' })).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// remove
// ─────────────────────────────────────────────────────────────────────────────
describe('BranchService.remove', () => {
  it('soft-deletes a branch', async () => {
    Branch.findByPk.mockResolvedValue(mockBranch);
    mockBranch.update.mockResolvedValue(true);
    mockBranch.destroy.mockResolvedValue(true);

    const result = await BranchService.remove(mockActor, 'brn-uuid-001');
    expect(mockBranch.destroy).toHaveBeenCalled();
    expect(result).toMatchObject({ uuid: 'brn-uuid-001' });
  });

  it('throws NOT_FOUND when branch does not exist', async () => {
    Branch.findByPk.mockResolvedValue(null);
    await expect(BranchService.remove(mockActor, 'bad-uuid')).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
