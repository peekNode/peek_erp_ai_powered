'use strict';

jest.mock('../data/queries', () => ({
  totalsByBranch: jest.fn(async () => [{ branch_id: 'b1', revenue: 100, bills: 2, gross_profit: 20, net_profit: 5 }]),
}));
jest.mock('../db', () => ({ withTenant: jest.fn() }));
jest.mock('../repositories/ai.repository', () => ({
  createConversation: jest.fn(async (_c, title) => ({ id: 'c1', title })),
  findConversation: jest.fn(async () => null),
  listMessages: jest.fn(async () => []),
  saveTurn: jest.fn(async () => 'm1'),
  tokensThisMonth: jest.fn(async () => 0),
}));
jest.mock('../data/directory', () => ({ getDirectory: jest.fn(), getAiSettings: jest.fn() }));

const q = require('../data/queries');
const repo = require('../repositories/ai.repository');
const directory = require('../data/directory');
const { resolvePeriod, today } = require('../tools/periods');
const { executeTool, toolsFor, TOOLS, clearToolCache } = require('../tools');
const { reorderPlan } = require('../tools/modules/inventory');
const { detectIntent } = require('../assistant/intent');
const { ask, clearAnswerCache } = require('../assistant/chat.service');
const gateway = require('../gateway');
const { redact } = require('../safety/redact');
const limits = require('../safety/limits');
const { detectLanguage } = require('../locales');

const BRANCHES = [
  { uuid: 'b1', name: 'Colombo Main' },
  { uuid: 'b2', name: 'Negombo' },
  { uuid: 'b3', name: 'Galle' },
];
const ALL = [...new Set(TOOLS.flatMap((t) => t.permissions))].map((p) => `BACKEND:${p}:READ`);

const ctx = (over = {}) => ({
  businessId: 'biz',
  userId: 'u1',
  currency: 'LKR',
  permissions: new Set(ALL),
  permissionKey: 'all',
  branches: BRANCHES,
  accessibleBranchIds: null,
  selectedBranch: null,
  day: '2026-12-15',
  branchName: (id) => BRANCHES.find((b) => b.uuid === id)?.name,
  staffName: () => 'A',
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  clearToolCache();
  clearAnswerCache();
  limits.reset();
});

describe('periods', () => {
  test('a running month is compared with the same days of the month before', () => {
    expect(resolvePeriod({ period: 'this_month' }, '2026-12-15')).toMatchObject({
      from: '2026-12-01', to: '2026-12-15', prevFrom: '2026-11-01', prevTo: '2026-11-15', includesToday: true,
    });
  });
  test('month ends, weeks and custom ranges', () => {
    expect(resolvePeriod({ period: 'this_month' }, '2026-03-31').prevTo).toBe('2026-02-28');
    expect(resolvePeriod({ period: 'last_week' }, '2026-12-15')).toMatchObject({ from: '2026-12-07', to: '2026-12-13', prevFrom: '2026-11-30' });
    expect(resolvePeriod({ from: '2026-08-01', to: '2026-08-31' }, '2026-12-15')).toMatchObject({ prevFrom: '2026-07-01', prevTo: '2026-07-31' });
    expect(resolvePeriod({ from: '2026-12-10', to: '2027-01-31' }, '2026-12-15').to).toBe('2026-12-15');
  });
  test('today follows the shop timezone', () => {
    expect(today('Asia/Colombo', new Date('2026-12-14T20:00:00Z'))).toBe('2026-12-15');
  });
});

describe('tool executor', () => {
  test('the business comes from the session and cannot be passed in', async () => {
    const ok = await executeTool(ctx(), 'get_business_overview', { period: 'today' });
    expect(ok.status).toBe('success');
    expect(q.totalsByBranch.mock.calls[0][0]).toEqual({ businessId: 'biz', branchIds: null });
    for (const extra of [{ business_id: 'other' }, { branch_id: 'b2' }, { user_id: 'x' }]) {
      expect((await executeTool(ctx(), 'get_business_overview', extra)).status).toBe('invalid');
    }
  });

  test('a branch manager cannot reach another branch', async () => {
    const manager = ctx({ branches: [BRANCHES[0]], accessibleBranchIds: ['b1'] });
    const denied = await executeTool(manager, 'get_business_overview', { branch: 'Negombo' });
    expect(denied.status).toBe('denied');
    expect(q.totalsByBranch).not.toHaveBeenCalled();
    await executeTool(manager, 'get_business_overview', {});
    expect(q.totalsByBranch.mock.calls[0][0].branchIds).toEqual(['b1']);
  });

  test('results are never shared between different access scopes', async () => {
    await executeTool(ctx(), 'get_business_overview', {});
    const calls = q.totalsByBranch.mock.calls.length;
    await executeTool(ctx(), 'get_business_overview', {});
    expect(q.totalsByBranch).toHaveBeenCalledTimes(calls); // cached
    await executeTool(ctx({ accessibleBranchIds: ['b1'] }), 'get_business_overview', {});
    await executeTool(ctx({ businessId: 'biz2' }), 'get_business_overview', {});
    expect(q.totalsByBranch).toHaveBeenCalledTimes(calls * 3);
  });

  test('missing permission, unknown tool, unreadable arguments', async () => {
    const limited = ctx({ permissions: new Set(['BACKEND:RETAIL:CURRENT_STOCK:LIST']) });
    expect((await executeTool(limited, 'get_profit_loss', {})).status).toBe('denied');
    expect(toolsFor(limited).map((t) => t.name)).toEqual(['get_reorder_suggestions', 'get_stock_risks']);
    expect((await executeTool(ctx(), 'run_sql', { sql: 'DROP' })).status).toBe('denied');
    expect((await executeTool(ctx(), 'get_business_overview', null)).status).toBe('invalid');
    expect((await executeTool(ctx(), 'get_business_overview', { from: '2026-02-31' })).status).toBe('invalid');
  });
});

test('the system prompt lists exactly the periods the tools accept', () => {
  const { PERIODS } = require('../tools/periods');
  const listed = require('../prompts').load('system').match(/period is one of: ([^.]+)/)[1];
  expect(listed.split(', ')).toEqual(PERIODS);
});

describe('reorder suggestions', () => {
  const item = (o) => ({ product_id: 'p', minimum: 10, on_order: 0, deliveries: 4, cost: 5, price: 8, ...o });
  test('subtract stock and open orders, and find spare stock elsewhere', () => {
    const [low] = reorderPlan([
      item({ branch_id: 'b1', on_hand: 4, per_day: 10, on_order: 20 }),
      item({ branch_id: 'b2', on_hand: 500, per_day: 2 }),
    ]);
    expect(low).toMatchObject({ branch_id: 'b1', suggested_order: 56, donor: { branch_id: 'b2' } });
  });
  test('daily deliveries are ordered for two days, not a week', () => {
    const [fish] = reorderPlan([item({ branch_id: 'b1', on_hand: 0, per_day: 10, deliveries: 28, minimum: 0 })]);
    expect(fish.suggested_order).toBe(20);
  });
});

describe('intent', () => {
  const find = (text, previous) => {
    const r = detectIntent(text, { branches: BRANCHES }, previous);
    return r && [r.tool, r.args, r.confident];
  };
  test.each([
    ["What are today's sales?", 'get_business_overview', { period: 'today' }],
    ['Why did sales decrease this week?', 'explain_sales_change', { period: 'this_week' }],
    ['What was the net profit last month in Galle?', 'get_profit_loss', { period: 'last_month', branch: 'Galle' }],
    ['Show the sales trend of the last 30 days', 'get_sales_trend', { period: 'last_30_days' }],
    ['Which products are running low?', 'get_reorder_suggestions', {}],
    ['What should I improve?', 'get_business_alerts', {}],
    ['Which branch is best this month?', 'compare_branches', { period: 'this_month' }],
    ['Who owes us money?', 'get_outstanding_payments', { type: 'receivable' }],
    ['Which customers have not purchased for 60 days?', 'get_customers', { kind: 'lapsed' }],
    ['இன்றைய விற்பனை எவ்வளவு?', 'get_business_overview', { period: 'today' }],
    ['கடந்த மாத நிகர இலாபம் எவ்வளவு?', 'get_profit_loss', { period: 'last_month' }],
    ['අද විකුණුම් කීයද?', 'get_business_overview', { period: 'today' }],
    ['ගිය මාසයේ ශුද්ධ ලාභය කීයද?', 'get_profit_loss', { period: 'last_month' }],
  ])('%s', (text, tool, args) => {
    expect(find(text)).toEqual([tool, args, true]);
  });
  test('every suggested question works without the AI, in each language', () => {
    for (const lang of ['en', 'ta', 'si']) {
      for (const [tool, text] of Object.entries(require(`../locales/${lang}.json`).questions)) {
        expect([lang, text, find(text)?.[0], find(text)?.[2]]).toEqual([lang, text, tool, true]);
      }
    }
  });
  test('report shortcuts set their period, in each language', () => {
    for (const lang of ['en', 'ta', 'si']) {
      for (const [period, text] of Object.entries(require(`../locales/${lang}.json`).reports)) {
        expect([text, find(text)]).toEqual([text, ['get_business_report', { period }, true]]);
      }
    }
  });
  test('follow-ups reuse the last tool; unclear dates and branches go to the model', () => {
    const previous = { tool: 'get_profit_loss', args: { period: 'this_month', branch: 'Galle' } };
    expect(find('What about last month?', previous)).toEqual(['get_profit_loss', { period: 'last_month', branch: 'Galle' }, true]);
    expect(find('sales in August')[2]).toBe(false);
    expect(find('sales of the Kandy branch')[2]).toBe(false);
    expect(find('Tell me a joke')).toBeNull();
  });
});

describe('safety', () => {
  test('contact details and secrets are removed, amounts and dates stay', () => {
    expect(redact('call 077 123 4567 or a.b@c.lk, password: hunter2')).toBe('call [phone] or [email], password [secret]');
    expect(redact('sales 1,234,567 on 2026-12-15, PO-5557, 52527343.70')).toBe('sales 1,234,567 on 2026-12-15, PO-5557, 52527343.70');
  });
  test('requests per user are limited', () => {
    const who = { businessId: 'b', userId: 'u' };
    const results = Array.from({ length: 13 }, () => limits.allowRequest(who, 1000));
    expect(results.filter(Boolean)).toHaveLength(12);
    expect(limits.allowRequest(who, 70_000)).toBe(true);
  });
  test('language follows the script', () => {
    expect([detectLanguage('sales?'), detectLanguage('விற்பனை'), detectLanguage('විකුණුම්')]).toEqual(['en', 'ta', 'si']);
  });
});

describe('a question', () => {
  const USAGE = { input: 100, cached: 400, cacheWrite: 0, output: 50 };
  const run = async (message, { header = ALL, scope = null, conversationId } = {}) => {
    const events = [];
    const req = {
      user: { business_id: 'biz', user_uuid: 'u1', branch_scope: scope, roles: ['owner'] },
      headers: { 'x-user-permissions': JSON.stringify(header) },
    };
    await ask(req, { message, conversationId }, (event, data) => events.push([event, data]), new AbortController().signal);
    return { events, done: events.find(([e]) => e === 'done')[1], saved: repo.saveTurn.mock.calls.at(-1)[1] };
  };
  const provider = (replies) => {
    const generateResponse = jest.fn(async ({ onText, state }) => {
      const r = replies.shift();
      if (r instanceof Error) throw r;
      if (r.text) onText(r.text);
      return { state: [...state, { role: 'assistant', content: r.text || 'call' }], toolCalls: r.calls || [], stop: r.stop || 'end', usage: USAGE };
    });
    gateway.setProviderForTests({
      name: 'test', models: { main: 'gpt-6.1-terra', lite: 'gpt-6-luna' }, generateResponse,
      toolResults: (results) => results.map((r) => ({ role: 'user', content: r.content })),
    });
    return generateResponse;
  };

  beforeEach(() => {
    directory.getDirectory.mockResolvedValue({ business: { name: 'Shop', currency: 'LKR' }, branches: BRANCHES, staff: [] });
    directory.getAiSettings.mockResolvedValue({ language: 'Auto', style: 'Short', enabled: true, monthlyTokenLimit: 1000, timezone: 'Asia/Colombo' });
  });
  afterEach(() => gateway.setProviderForTests(null));

  test('a known question needs one call to the cheaper model, and none when repeated', async () => {
    const model = provider([{ text: 'Good.' }]);
    const first = await run('How are sales this month?');
    expect(model).toHaveBeenCalledTimes(1);
    expect(model.mock.calls[0][0].model).toBe('gpt-6-luna');
    expect(model.mock.calls[0][0].state[0].content).toContain('revenue: 100');
    expect(first.saved.usage.cost).toBeCloseTo((100 * 0.1 + 400 * 0.01 + 50 * 0.5) / 1e6);
    const again = await run('how are sales this month');
    expect(model).toHaveBeenCalledTimes(1);
    expect(again.done).toMatchObject({ answer: 'Good.', usage: { from_cache: true, output_tokens: 0 } });
  });

  test('the system prompt is the same for every user and question', async () => {
    const model = provider([{ text: 'a' }, { text: 'b' }]);
    await run('How are sales today?');
    await run('Tell me about the shop', { scope: ['b1'] });
    const [a, b] = model.mock.calls.map(([x]) => x.system);
    expect(a).toBe(b);
    expect(a).not.toMatch(/\{\{|20\d\d-/);
  });

  test('a denied tool call is returned to the model and recorded', async () => {
    const model = provider([
      { calls: [{ id: '1', name: 'get_business_overview', args: { branch: 'Negombo' } }] },
      { text: 'You have no access to Negombo.' },
    ]);
    const { saved } = await run('Compare me with the neighbour', { scope: ['b1'] });
    expect(model.mock.calls[1][0].state.at(-1).content).toContain('No access to a branch');
    expect(saved.tools).toEqual([expect.objectContaining({ status: 'denied' })]);
    expect(q.totalsByBranch).not.toHaveBeenCalled();
  });

  test('asking about a branch outside the access is refused without a model call', async () => {
    const model = provider([]);
    const { done, saved } = await run('sales in Negombo this month', { scope: ['b1'] });
    expect(model).not.toHaveBeenCalled();
    expect(done).toMatchObject({ notice: 'no_branch_access', sources: [] });
    expect(saved.tools[0].status).toBe('denied');
  });

  test('when the provider fails the figures are still shown', async () => {
    provider([new Error('503')]);
    const { events, saved } = await run('How are sales this month?');
    expect(events.map(([e]) => e)).toEqual(expect.arrayContaining(['block', 'replace', 'done']));
    expect(saved.usage.status).toBe('failed');
    expect(saved.answer).toContain('not answering');
  });

  test('a half-written answer is not kept when the provider fails', async () => {
    provider([{ text: 'Let me look', calls: [{ id: '1', name: 'get_business_overview', args: {} }] }, new Error('x')]);
    const { saved } = await run('Tell me something');
    expect(saved.answer).not.toContain('Let me look');
  });

  test('over the monthly limit the model is not called', async () => {
    const model = provider([]);
    repo.tokensThisMonth.mockResolvedValueOnce(1000);
    const { done } = await run('இந்த மாத விற்பனை எப்படி?');
    expect(model).not.toHaveBeenCalled();
    expect(done).toMatchObject({ notice: 'over_budget' });
    expect(detectLanguage(done.answer)).toBe('ta');
  });

  test('a conversation of somebody else is not found, a foreign branch is refused', async () => {
    provider([]);
    await expect(run('hi', { conversationId: 'other' })).rejects.toMatchObject({ statusCode: 404 });
    const req = { user: { business_id: 'biz', user_uuid: 'u', branch_scope: ['b1'], roles: [] }, headers: {} };
    await expect(ask(req, { message: 'hi', branchId: 'b2' }, () => {}, {})).rejects.toMatchObject({ statusCode: 403 });
  });

  test('a model that never stops asking for tools is stopped', async () => {
    const call = () => ({ calls: [{ id: '1', name: 'get_business_overview', args: {} }] });
    const model = provider(Array.from({ length: 20 }, call));
    const { saved } = await run('Tell me something');
    expect(model.mock.calls.length).toBeLessThanOrEqual(6);
    expect(saved.usage.status).toBe('failed');
  });
});
