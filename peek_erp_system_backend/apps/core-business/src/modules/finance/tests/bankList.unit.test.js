const { Op } = require('sequelize');

jest.mock('../../../models', () => ({ Bank: { findAndCountAll: jest.fn() }, sequelize: {} }));
jest.mock('../../../globals/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));

const { Bank } = require('../../../models');
const bankRepository = require('../repositories/bank.repository');
const bankService = require('../services/bank.service');
const { canReadAccounts } = require('../controllers/bank.controller');
const { runWithRequestContext } = require('../../../utils/requestContext');

const account = {
  uuid: 'b1',
  bank_code: 'BNK-0001',
  branch_id: 'colombo',
  bank_name: 'National Bank',
  branch_name: 'Fort',
  account_type: 'current',
  account_holder_name: 'Harvest Lane',
  account_number: '1234567890',
  current_balance: '37704670.93',
  is_cheque_enabled: true,
  is_card_enabled: true,
  is_active: true,
};

describe('Bank account list', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Bank.findAndCountAll.mockResolvedValue({ count: 1, rows: [{ get: () => ({ ...account }) }] });
  });

  it('shows balance and number only to people who may read accounts', () => {
    const req = (p) => ({ headers: { 'x-user-permissions': JSON.stringify(p) } });
    expect(canReadAccounts(req(['BACKEND:FINANCE:ACCOUNT:LIST', 'BACKEND:FINANCE:ACCOUNT:READ']))).toBe(true);
    expect(canReadAccounts(req(['BACKEND:FINANCE:ACCOUNT:LIST']))).toBe(false);
    expect(canReadAccounts({ headers: {} })).toBe(false);
    expect(canReadAccounts({ headers: { 'x-user-permissions': 'not json' } })).toBe(false);
  });

  it('gives a cashier the name and the last digits, never the balance', async () => {
    const { banks } = await bankService.listBanks('biz', {}, false);
    expect(banks[0]).toMatchObject({ uuid: 'b1', bank_name: 'National Bank', account_number: '••••7890' });
    expect(banks[0]).not.toHaveProperty('current_balance');
  });

  it('gives the owner everything', async () => {
    const { banks } = await bankService.listBanks('biz', {}, true);
    expect(banks[0].get().current_balance).toBe('37704670.93');
  });

  it('limits branch staff to their branches and accounts of the whole business', async () => {
    await runWithRequestContext({ branchScope: ['colombo'] }, () =>
      bankRepository.findAllPaginated('biz', { limit: 10, offset: 0 }),
    );
    const { where } = Bank.findAndCountAll.mock.calls[0][0];
    expect(where.business_id).toBe('biz');
    expect(where[Op.or]).toEqual([{ branch_id: { [Op.in]: ['colombo'] } }, { branch_id: null }]);
  });

  it('does not limit people who work for the whole business', async () => {
    await bankRepository.findAllPaginated('biz', { limit: 10, offset: 0 });
    expect(Bank.findAndCountAll.mock.calls[0][0].where[Op.or]).toBeUndefined();
  });
});
