'use strict';

jest.mock('../suggestions/repository', () => ({
  lastRun: jest.fn(), pairsFor: jest.fn(), sellable: jest.fn(), replacePairs: jest.fn(), billLines: jest.fn(), saveResults: jest.fn(), activeBusinesses: jest.fn(),
}));
jest.mock('../suggestions/pairs', () => ({ findPairs: jest.fn() }));
jest.mock('../explain/screens', () => ({
  SCREENS: {
    sales: { needs: ['OVERVIEW:DAILY_ANALYTICS'], sections: { trend: ['trend'] }, load: jest.fn(async () => ({ trend: [{ name: 'A', revenue: 5 }], secret: 1 })) },
  },
  SNAPSHOT: new Set(),
}));
jest.mock('../repositories/ai.repository', () => ({
  findExplanation: jest.fn(), saveExplanation: jest.fn(async () => ({ created_at: 'now' })), saveUsage: jest.fn(), tokensThisMonth: jest.fn(async () => 0),
}));
jest.mock('../gateway', () => ({ getProvider: jest.fn(), estimateCost: jest.fn(() => 0) }));
jest.mock('../tools', () => ({ mayUse: jest.fn(() => true) }));
jest.mock('../safety/limits', () => ({ allowRequest: jest.fn(() => true) }));

const sRepo = require('../suggestions/repository');
const { findPairs } = require('../suggestions/pairs');
const { suggest, saveResults, refresh, rank } = require('../suggestions/service');
const { compact } = require('../explain/compact');
const { explain } = require('../explain/service');
const repo = require('../repositories/ai.repository');
const gateway = require('../gateway');
const { mayUse } = require('../tools');
const { SCREENS } = require('../explain/screens');
const GUIDE = require('../explain/guide.json');

beforeEach(() => jest.clearAllMocks());

describe('suggestions', () => {
  const ctx = { businessId: 'b', userId: 'u', branchId: 'br' };

  test('a strong connection beats a popular product, and the latest product counts more', () => {
    const popular = { product_id: 'p1', with_product_id: 'rice', share: 0.16, lift: 1.6 };
    const strong = { product_id: 'p1', with_product_id: 'sauce', share: 0.4, lift: 10 };
    expect(rank([popular, strong], 'p1').map((r) => r.product_id)).toEqual(['sauce', 'rice']);
    const same = (product_id, with_product_id) => ({ product_id, with_product_id, share: 0.2, lift: 4 });
    expect(rank([same('old', 'x'), same('new', 'y')], 'new')[0].product_id).toBe('y');
  });

  test('only products in stock at the branch are suggested', async () => {
    sRepo.lastRun.mockResolvedValue(new Date());
    sRepo.pairsFor.mockResolvedValue([{ product_id: 'p', with_product_id: 'in', share: 0.3, lift: 3 }, { product_id: 'p', with_product_id: 'out', share: 0.5, lift: 9 }]);
    sRepo.sellable.mockResolvedValue([{ product_uuid: 'in', uuid: 's' }]);
    expect((await suggest(ctx, ['p'])).map((s) => s.product_uuid)).toEqual(['in']);
    expect(sRepo.sellable).toHaveBeenCalledWith('b', 'br', expect.any(Array));
    expect(await suggest({ ...ctx, branchId: null }, ['p'])).toEqual([]);
  });

  test('pairs are kept in both directions with their own share; weak ones are dropped', async () => {
    findPairs.mockResolvedValue({ pairs: [{ a: 'wipes', b: 'milk', together: 30, bills_a: 100, bills_b: 10000, lift: 5 }] });
    await refresh('b');
    expect(sRepo.replacePairs.mock.calls[0][1]).toEqual([{ product_id: 'wipes', with_product_id: 'milk', bills: 30, share: 0.3, lift: 5 }]);
  });

  test('amounts come from the bill, and a product that is not on it was not added', async () => {
    sRepo.billLines.mockResolvedValue([{ branch_id: 'br', product_id: 'a', amount: 250 }]);
    await saveResults(ctx, { sale_uuid: 's', added: ['a', 'fake'], removed: ['a', 'c'] });
    expect(sRepo.saveResults.mock.calls[0][1].map((r) => [r.productId, r.added, r.amount])).toEqual([['a', true, 250], ['c', false, 0]]);
    sRepo.billLines.mockResolvedValue([]);
    await expect(saveResults(ctx, { sale_uuid: 's', added: [], removed: [] })).rejects.toThrow('Bill not found');
  });
});

describe('figures for the model', () => {
  const period = { today: '2026-12-15', from: '2026-11-15' };

  test('ids and ready-made sentences are left out', () => {
    const text = compact({ rows: [{ product_id: 'secret-id', name: 'Rice', phone: '077' }], insights: ['x'] }, period);
    expect(text).toBe('rows: name\nRice');
  });

  test('unfinished days are left out and weeks are compared with weeks', () => {
    const trend = Array.from({ length: 31 }, (_, i) => ({ date: new Date(Date.UTC(2026, 10, 15 + i)).toISOString().slice(0, 10), revenue: i < 9 ? 100 : 200 }));
    trend[30].revenue = 1;
    const text = compact({ trend }, period);
    expect(text).not.toContain('2026-12-15');
    expect(text).toContain('2026-12-08 to 2026-12-14 | 200');
    expect(text).toMatch(/change from .*: revenue \+100%/);
  });

  test('incomplete weeks and months at both ends are left out', () => {
    const weeks = ['2026-11-09', '2026-11-16', '2026-12-07', '2026-12-14'].map((week) => ({ week, bills: 7 }));
    expect(compact({ weeks }, period).match(/2026-\d\d-\d\d \|/g)).toEqual(['2026-11-16 |', '2026-12-07 |']);
    const months = ['2025-12', '2026-01', '2026-11', '2026-12'].map((month) => ({ month, bills: 7 }));
    expect(compact({ months }, period).match(/202\d-\d\d \|/g)).toEqual(['2026-01 |', '2026-11 |']);
  });
});

describe('explain', () => {
  const ctx = {
    businessId: 'business', userId: 'u', permissions: [], day: '2026-12-15', currency: 'LKR', branches: [], accessibleBranchIds: null,
    scope: { branchIds: null }, settings: { language: 'English', monthlyTokenLimit: 0 },
  };
  const wanted = { screen: 'sales', section: 'trend', from: '2026-11-15', to: '2026-12-15', group_by: 'day' };
  const run = async (c = ctx, w = wanted) => {
    const events = [];
    await explain(c, w, (event, data) => events.push([event, data]), new AbortController().signal);
    return events.at(-1)[1];
  };
  const generateResponse = jest.fn(async ({ onText }) => {
    onText('**What happened** Good. **What to do** Order.');
    return { stop: 'end', usage: { input: 1, cached: 0, cacheWrite: 0, output: 1 } };
  });
  beforeEach(() => {
    mayUse.mockReturnValue(true);
    repo.findExplanation.mockResolvedValue(null);
    gateway.getProvider.mockResolvedValue({ name: 'x', models: { main: 'm' }, generateResponse });
  });

  test('without permission nothing is loaded, not even a saved text', async () => {
    mayUse.mockReturnValue(false);
    await expect(run()).rejects.toThrow('not permitted');
    expect(repo.findExplanation).not.toHaveBeenCalled();
  });

  test('a saved text and a first look never call the AI service', async () => {
    expect((await run(ctx, { ...wanted, cached_only: true })).text).toBe('');
    repo.findExplanation.mockResolvedValue({ text: 'saved', created_at: 'then' });
    expect(await run()).toMatchObject({ text: 'saved', from_cache: true });
    expect(generateResponse).not.toHaveBeenCalled();
  });

  test('people with other branches never share a text', async () => {
    await run();
    await run({ ...ctx, scope: { branchIds: ['one'] } });
    const [a, b] = repo.findExplanation.mock.calls.map((c) => c[1]);
    expect(a).not.toBe(b);
  });

  test('only the figures of the chart are sent; paragraphs are separated; usage is logged', async () => {
    expect((await run()).text).toBe('**What happened** Good.\n\n**What to do** Order.');
    const sent = generateResponse.mock.calls[0][0].state[0].content;
    expect(sent).toContain('revenue');
    expect(sent).not.toContain('secret');
    expect(repo.saveUsage.mock.calls[0][1]).toMatchObject({ feature: 'explain', status: 'success' });
  });

  test('a failed answer is not saved', async () => {
    generateResponse.mockRejectedValueOnce(Object.assign(new Error('busy'), { status: 429 }));
    expect((await run()).notice).toMatch(/limit/);
    expect(repo.saveExplanation).not.toHaveBeenCalled();
  });
});

test('every chart has a guide in all three languages', () => {
  const { SCREENS: real } = jest.requireActual('../explain/screens');
  const ids = Object.entries(real).flatMap(([name, s]) => Object.keys(s.sections).map((k) => `${name}.${k}`));
  expect(ids.filter((id) => !['en', 'ta', 'si'].every((l) => GUIDE[id]?.[l]))).toEqual([]);
  expect(Object.keys(GUIDE).filter((id) => !ids.includes(id))).toEqual([]);
  expect(SCREENS.sales).toBeDefined();
});
