const { EventEmitter } = require('events');

jest.mock('http', () => ({ request: jest.fn() }));
jest.mock('../globals/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));

const http = require('http');
const businessAccessGuard = require('./business-access.middleware');
const { requiredPermissions } = businessAccessGuard;

/** core-system answers the access check with this */
function answer(data, status = 200) {
  http.request.mockImplementation((_opts, cb) => {
    const req = new EventEmitter();
    req.end = () => {
      const res = new EventEmitter();
      res.statusCode = status;
      cb(res);
      res.emit('data', JSON.stringify({ data }));
      res.emit('end');
    };
    req.destroy = () => {};
    return req;
  });
}

let n = 0;
async function call(method, path, { branch, body, query } = {}) {
  n += 1; // a new user each time, so the short cache never answers
  const req = {
    method,
    path,
    user: { id: `user-${n}` },
    headers: { 'x-business-id': 'biz', ...(branch ? { 'x-branch-id': branch } : {}) },
    body,
    query,
  };
  const res = { statusCode: 200, status: jest.fn(function (s) { this.statusCode = s; return this; }), json: jest.fn(function (b) { this.body = b; return this; }) };
  const next = jest.fn();
  await businessAccessGuard()(req, res, next);
  return { passed: next.mock.calls.length === 1, status: res.statusCode, code: res.body?.error?.code || res.body?.code, req };
}

const OWNER = { allowed: true, business_wide: true, permissions: ['BACKEND:RETAIL:SALES:LIST', 'BACKEND:RETAIL:SALES:CREATE', 'BACKEND:FINANCE:ACCOUNT:LIST', 'BACKEND:RETAIL:INSTALLMENT:CREATE'] };
const CASHIER = { allowed: true, business_wide: false, branch_uuids: ['colombo'], permissions: ['BACKEND:RETAIL:SALES:LIST', 'BACKEND:RETAIL:SALES:CREATE'] };

describe('Gateway: which permission an address needs', () => {
  it.each([
    ['GET', '/api/v1/sales', 'BACKEND:RETAIL:SALES:LIST'],
    ['POST', '/api/v1/sales', 'BACKEND:RETAIL:SALES:CREATE'],
    ['POST', '/api/v1/sales/s1/return', 'BACKEND:RETAIL:SALES:REFUND'],
    ['PUT', '/api/v1/purchases/p1/receive', 'BACKEND:RETAIL:PURCHASE:RECEIVE'],
    ['GET', '/api/v1/reports/sales.daily/export', 'BACKEND:RETAIL:REPORT:EXPORT'],
    ['GET', '/api/v1/finance/banks', 'BACKEND:FINANCE:ACCOUNT:LIST'],
    ['POST', '/api/v1/ai/actions/a1/approve', 'BACKEND:AI:ACTION:APPROVE'],
    ['GET', '/api/v1/analytics/overview', 'BACKEND:OVERVIEW:DASHBOARD:LIST'],
  ])('%s %s needs %s', (method, path, code) => {
    expect(requiredPermissions(method, path)).toContain(code);
  });

  it('an address without a rule needs a permission nobody has', () => {
    expect(requiredPermissions('GET', '/api/v1/unknown')).toBeNull();
  });
});

describe('Gateway: access to business data', () => {
  beforeEach(() => jest.clearAllMocks());

  it('lets a person through with the permission', async () => {
    answer(OWNER);
    const r = await call('GET', '/api/v1/sales');
    expect(r.passed).toBe(true);
    expect(r.req.headers['x-branch-scope']).toBe('all');
  });

  it('refuses a missing permission', async () => {
    answer(CASHIER);
    const r = await call('GET', '/api/v1/finance/banks', { branch: 'colombo' });
    expect(r).toMatchObject({ passed: false, status: 403, code: 'PERMISSION_DENIED' });
  });

  it('refuses another business', async () => {
    answer({ allowed: false, code: 'BUSINESS_OUT_OF_SCOPE', message: 'This business is outside your access' });
    expect(await call('GET', '/api/v1/sales')).toMatchObject({ passed: false, status: 403, code: 'BUSINESS_OUT_OF_SCOPE' });
  });

  it('keeps branch staff in their branch, also through the body or the address', async () => {
    answer(CASHIER);
    expect((await call('GET', '/api/v1/sales', { branch: 'colombo' })).passed).toBe(true);
    answer(CASHIER);
    expect(await call('POST', '/api/v1/sales', { branch: 'colombo', body: { branch_id: 'galle' } })).toMatchObject({ status: 403, code: 'BRANCH_OUT_OF_SCOPE' });
    answer(CASHIER);
    expect(await call('GET', '/api/v1/sales', { branch: 'colombo', query: { branch_id: 'galle' } })).toMatchObject({ status: 403, code: 'BRANCH_OUT_OF_SCOPE' });
  });

  it('gives branch staff their only branch when none is chosen', async () => {
    answer(CASHIER);
    const r = await call('GET', '/api/v1/sales');
    expect(r.passed).toBe(true);
    expect(r.req.headers['x-branch-id']).toBe('colombo');
    expect(JSON.parse(r.req.headers['x-branch-scope'])).toEqual(['colombo']);
  });

  it('does not trust a branch scope sent by the browser', async () => {
    answer(CASHIER);
    const r = await call('GET', '/api/v1/sales', { branch: 'colombo' });
    r.req.headers['x-branch-scope'] = 'all';
    answer(CASHIER);
    const again = { ...r.req, user: { id: 'other' }, headers: { 'x-business-id': 'biz', 'x-branch-id': 'colombo', 'x-branch-scope': 'all' } };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await businessAccessGuard()(again, res, jest.fn());
    expect(again.headers['x-branch-scope']).toBe('["colombo"]');
  });

  it('refuses what the plan does not include, also hire purchase at the till', async () => {
    answer({ ...OWNER, plan: { name: 'Starter', locked_modules: ['installments'], locked_permissions: [] } });
    const r = await call('POST', '/api/v1/sales', { body: { items: [{ product_uuid: 'p', use_installment: true }] } });
    expect(r).toMatchObject({ passed: false, status: 403, code: 'PLAN_UPGRADE_REQUIRED' });
  });

  it('refuses an address without a rule', async () => {
    answer(OWNER);
    expect(await call('GET', '/api/v1/sales-secret-backdoor')).toMatchObject({ passed: false, status: 403 });
  });

  it('fails closed when core-system cannot be asked', async () => {
    answer({}, 500);
    expect(await call('GET', '/api/v1/sales')).toMatchObject({ passed: false, status: 503, code: 'ACCESS_CHECK_UNAVAILABLE' });
  });
});
