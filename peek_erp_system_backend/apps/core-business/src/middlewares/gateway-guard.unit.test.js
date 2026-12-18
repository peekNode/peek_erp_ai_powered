const guard = require('./gateway-guard.middleware');

const run = (secret) => {
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  const next = jest.fn();
  guard({ headers: secret ? { 'x-gateway-secret': secret } : {}, path: '/cb/api/v1/sales' }, res, next);
  return { passed: next.mock.calls.length === 1, status: res.status.mock.calls[0]?.[0] };
};

describe('Requests must come through the gateway', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  it('accepts the right secret and refuses a wrong or missing one', () => {
    process.env.GATEWAY_SECRET = 'right-secret';
    expect(run('right-secret').passed).toBe(true);
    expect(run('wrong-secret')).toEqual({ passed: false, status: 403 });
    expect(run(null)).toEqual({ passed: false, status: 403 });
  });

  it('refuses everything on the server when no secret is set, also the old default', () => {
    delete process.env.GATEWAY_SECRET;
    process.env.NODE_ENV = 'production';
    expect(run('default-secret').passed).toBe(false);
    expect(run('peek-erp-gateway-secret-2025').passed).toBe(false);
  });
});
