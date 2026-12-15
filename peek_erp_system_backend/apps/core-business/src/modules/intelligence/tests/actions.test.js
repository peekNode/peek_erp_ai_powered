'use strict';

jest.mock('../data/queries', () => ({
  findProducts: jest.fn(), findSuppliers: jest.fn(), lastPurchases: jest.fn(), batches: jest.fn(), orderable: jest.fn(), stockPosition: jest.fn(),
}));
jest.mock('../db', () => ({ withTenant: jest.fn() }));
jest.mock('../repositories/actions.repository', () => ({
  countPending: jest.fn(async () => 0), save: jest.fn(async (_c, d) => d.map((_x, i) => `a${i}`)), list: jest.fn(),
  overtaken: jest.fn(async () => false), claim: jest.fn(async () => true), finish: jest.fn(async () => {}), close: jest.fn(async () => true), denied: jest.fn(async () => {}),
}));
jest.mock('../../purchase/services/purchase.service', () => ({ createPurchase: jest.fn(async () => ({ purchase_no: 'PO-1', uuid: 'p' })) }));
jest.mock('../../inventory/services/stockAdjustment.service', () => ({
  createDraft: jest.fn(async () => ({ uuid: 'adj', adjustment_code: 'ADJ-1' })), approveAdjustment: jest.fn(async () => {}), rejectAdjustment: jest.fn(async () => {}),
}));
jest.mock('../../notifications/services/internal.notification.service', () => ({ _sendToUser: jest.fn() }));

const ApiError = require('../../../utils/ApiError');
const q = require('../data/queries');
const repo = require('../repositories/actions.repository');
const purchases = require('../../purchase/services/purchase.service');
const adjustments = require('../../inventory/services/stockAdjustment.service');
const actions = require('../actions/service');
const { executeTool, toolsFor } = require('../tools');
const { detectIntent } = require('../assistant/intent');

const id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const [MILK, RICE, COLOMBO, NEGOMBO, SUPPLIER, STOCK] = [1, 2, 3, 4, 5, 6].map(id);
const BRANCHES = [{ uuid: COLOMBO, name: 'Colombo Main' }, { uuid: NEGOMBO, name: 'Negombo' }];
const PREPARE = ['RETAIL:PURCHASE:CREATE', 'RETAIL:STOCK_MOVEMENT:CREATE'];
const APPROVE = [...PREPARE, 'AI:ACTION:APPROVE', 'RETAIL:STOCK_MOVEMENT:UPDATE'];

const ctx = (codes = APPROVE, over = {}) => ({
  businessId: 'biz', userId: 'u1', day: '2026-12-15', currency: 'LKR',
  permissions: new Set(codes.map((c) => `BACKEND:${c}`)), permissionKey: 'k',
  branches: BRANCHES, accessibleBranchIds: null, selectedBranch: null, conversationId: 'c1',
  branchName: (b) => BRANCHES.find((x) => x.uuid === b)?.name, staffName: () => 'A', ...over,
});
const manager = (codes) => ctx(codes, { branches: [BRANCHES[1]], accessibleBranchIds: [NEGOMBO] });

const order = (over = {}) => ({
  id: 'a1', requested_by: 'u2', type: 'purchase_order', status: 'pending', branch_ids: [NEGOMBO], amount: 900,
  payload: {
    branch_id: NEGOMBO, supplier_id: SUPPLIER, supplier: 'Dairy Co',
    lines: [
      { product_id: MILK, product: 'Milk', quantity: 5, unit_cost: 100, selling_price: 130, min_price: 0, last_price: 0 },
      { product_id: RICE, product: 'Rice', quantity: 2, unit_cost: 200, selling_price: 250, min_price: 0, last_price: 0 },
    ],
  },
  ...over,
});
const batch = (over = {}) => ({ stock_id: STOCK, branch_id: COLOMBO, product_id: MILK, product: 'Milk', expiry_date: null, available: 10, unit_cost: 100, ...over });
const transfer = () => order({
  type: 'stock_transfer', branch_ids: [COLOMBO, NEGOMBO],
  payload: { branch_id: NEGOMBO, from_branch_id: COLOMBO, lines: [batch({ quantity: 4 })] },
});

beforeEach(() => {
  jest.clearAllMocks();
  q.orderable.mockResolvedValue({ supplier: true, products: new Set([MILK, RICE]) });
});

describe('preparing', () => {
  const past = { product_id: MILK, branch_id: NEGOMBO, supplier_id: SUPPLIER, supplier: 'Dairy Co', unit_cost: 100, selling_price: 130, purchased_at: '2026-12-01' };
  beforeEach(() => {
    q.findProducts.mockResolvedValue([{ id: MILK, name: 'Milk' }]);
    q.stockPosition.mockResolvedValue([]);
    q.lastPurchases.mockResolvedValue([past]);
  });
  const call = (c, args) => executeTool(c, 'prepare_action', { type: 'purchase_order', ...args });

  test('only saves a draft, with the price from the records', async () => {
    const r = await call(ctx(), { branch: 'Negombo', items: [{ product: 'milk', quantity: 5 }] });
    expect(r.status).toBe('success');
    expect(r.content).toContain('NOTHING is carried out yet');
    expect(repo.save.mock.calls[0][1][0]).toMatchObject({ amount: 500, payload: { supplier_id: SUPPLIER, lines: [{ quantity: 5, unit_cost: 100 }] } });
    expect(purchases.createPurchase).not.toHaveBeenCalled();
    expect(repo.claim).not.toHaveBeenCalled();
  });

  test('prices, ids and approval cannot be passed in by the model', async () => {
    for (const extra of [{ approved: true }, { supplier_id: SUPPLIER }, { items: [{ product: 'Milk', quantity: 1, price: 1 }] }, { items: [{ product: 'Milk', quantity: -1 }] }, { type: 'payment' }]) {
      expect((await call(ctx(), { branch: 'Negombo', ...extra })).status).toBe('invalid');
    }
    expect(repo.save).not.toHaveBeenCalled();
  });

  test('an unclear product is asked about, never guessed', async () => {
    q.findProducts.mockResolvedValue([{ id: MILK, name: 'Milk 1L' }, { id: RICE, name: 'Milk powder' }]);
    const r = await call(ctx(), { branch: 'Negombo', items: [{ product: 'Milk', quantity: 5 }] });
    expect(r.content).toContain('matches several: Milk 1L, Milk powder');
    expect(repo.save).not.toHaveBeenCalled();
  });

  test('needs the permission for that kind of action and access to the branches', async () => {
    expect(toolsFor(ctx(['RETAIL:SALES:CREATE'])).map((t) => t.name)).not.toContain('prepare_action');
    const r = await call(ctx(['RETAIL:STOCK_MOVEMENT:CREATE']), {});
    expect(r.status).toBe('denied');
    expect(repo.denied).toHaveBeenCalled();
    const other = await executeTool(manager(), 'prepare_action', { type: 'stock_transfer', branch: 'Negombo', from_branch: 'Colombo', items: [{ product: 'Milk', quantity: 1 }] });
    expect(other.status).toBe('denied');
  });

  test('a transfer uses the first batches to expire and says when there is too little', async () => {
    q.batches.mockResolvedValue([batch({ available: 3, expiry_date: '2026-12-20' }), batch({ stock_id: id(7), available: 4 })]);
    const r = await executeTool(ctx(), 'prepare_action', { type: 'stock_transfer', branch: 'Negombo', from_branch: 'Colombo Main', items: [{ product: 'Milk', quantity: 9 }] });
    expect(repo.save.mock.calls[0][1][0].payload.lines.map((l) => [l.stock_id, l.quantity])).toEqual([[STOCK, 3], [id(7), 4]]);
    expect(r.content).toContain('has only 7 of 9');
  });
});

describe('approving', () => {
  test('creates the order once, with the corrections of the approver', async () => {
    repo.list.mockResolvedValue([order()]);
    await expect(actions.approve(ctx(), 'a1', [{ index: 0, quantity: 3 }, { index: 1, quantity: 0 }])).resolves.toMatchObject({ reference: 'PO-1' });
    const [business, branch, user, input] = purchases.createPurchase.mock.calls[0];
    expect([business, branch, user]).toEqual(['biz', NEGOMBO, 'u1']);
    expect(input).toMatchObject({ status: 'ordered', items: [{ stock_uuid: MILK, quantity: 3, purchase_price: 100 }] });
    expect(input.items).toHaveLength(1);
    expect(repo.finish).toHaveBeenCalledWith(expect.anything(), 'a1', 'done', expect.objectContaining({ reference: 'PO-1' }));
  });

  test.each([
    ['no approval permission', () => ctx(PREPARE), order],
    ['no permission for this type', () => ctx(['AI:ACTION:APPROVE']), order],
    ['only one of the two branches', () => manager(APPROVE), transfer],
  ])('is refused: %s', async (_n, who, row) => {
    repo.list.mockResolvedValue([row()]);
    await expect(actions.approve(who(), 'a1', [])).rejects.toMatchObject({ statusCode: 403 });
    expect(repo.claim).not.toHaveBeenCalled();
    expect(repo.denied).toHaveBeenCalled();
  });

  test('a draft that is old, decided, lost to another click or unknown does nothing', async () => {
    for (const status of ['expired', 'done', 'running', 'rejected']) {
      repo.list.mockResolvedValueOnce([order({ status })]);
      await expect(actions.approve(ctx(), 'a1', [])).rejects.toMatchObject({ statusCode: 409 });
    }
    repo.list.mockResolvedValueOnce([order()]);
    repo.claim.mockResolvedValueOnce(false);
    await expect(actions.approve(ctx(), 'a1', [])).rejects.toMatchObject({ statusCode: 409 });
    repo.list.mockResolvedValueOnce([]);
    await expect(actions.approve(ctx(), 'a1', [])).rejects.toMatchObject({ statusCode: 404 });
    expect(purchases.createPurchase).not.toHaveBeenCalled();
  });

  test('a second draft for the same supplier and branch is not ordered on top', async () => {
    repo.list.mockResolvedValue([order()]);
    repo.overtaken.mockResolvedValueOnce(true);
    await expect(actions.approve(ctx(), 'a1', [])).rejects.toMatchObject({ statusCode: 409 });
    expect(purchases.createPurchase).not.toHaveBeenCalled();
  });

  test('stock is checked again, and the draft stays open when it has changed', async () => {
    repo.list.mockResolvedValue([transfer()]);
    q.batches.mockResolvedValue([batch({ available: 2 })]);
    await expect(actions.approve(ctx(), 'a1', [])).rejects.toMatchObject({ statusCode: 409, message: expect.stringContaining('only 2') });
    expect(repo.claim).not.toHaveBeenCalled();
    expect(q.batches.mock.calls[0][0]).toEqual({ businessId: 'biz', branchIds: [COLOMBO] });
  });

  test('a movement that fails is recorded and its adjustment is not left open', async () => {
    repo.list.mockResolvedValue([transfer()]);
    q.batches.mockResolvedValue([batch()]);
    adjustments.approveAdjustment.mockRejectedValueOnce(ApiError.badRequest('Insufficient Stock'));
    await expect(actions.approve(ctx(), 'a1', [])).rejects.toMatchObject({ statusCode: 400 });
    expect(adjustments.rejectAdjustment).toHaveBeenCalled();
    expect(repo.finish).toHaveBeenCalledWith(expect.anything(), 'a1', 'failed', { error: 'Insufficient Stock' });
  });

  test('a person may cancel their own draft, only an approver may reject another', async () => {
    repo.list.mockResolvedValue([order({ requested_by: 'u1' })]);
    await actions.reject(ctx(PREPARE), 'a1');
    expect(repo.close).toHaveBeenLastCalledWith(expect.anything(), 'a1', 'cancelled', undefined);
    repo.list.mockResolvedValue([order()]);
    await expect(actions.reject(ctx(PREPARE), 'a1')).rejects.toMatchObject({ statusCode: 403 });
    await actions.reject(ctx(), 'a1', 'too much');
    expect(repo.close).toHaveBeenLastCalledWith(expect.anything(), 'a1', 'rejected', 'too much');
  });
});

describe('recognising a request', () => {
  const tool = (text) => detectIntent(text, { branches: BRANCHES });
  test('plain requests need no model', () => {
    expect(tool('Prepare orders for the products running low')).toMatchObject({ tool: 'prepare_action', confident: true });
    expect(tool('create purchase orders for Negombo')).toMatchObject({ args: { type: 'purchase_order', branch: 'Negombo' } });
    expect(tool('write off expired stock')).toMatchObject({ args: { type: 'expired_write_off' } });
    expect(tool('குறைந்து வரும் பொருட்களுக்கு ஆர்டர் தயார் செய்')).toMatchObject({ tool: 'prepare_action' });
  });
  test('details, unknown branches and questions are not turned into drafts', () => {
    for (const text of ['order 50 milk from Dairy Co for Negombo', 'create orders for Kandy', 'Which products are running low?', 'do not create orders', 'what about Negombo?']) {
      expect(detectIntent(text, { branches: BRANCHES }, { tool: 'prepare_action', args: { type: 'purchase_order' } })?.tool).not.toBe('prepare_action');
    }
  });
});
