jest.mock('../../../models', () => ({
  Subscription: { findAll: jest.fn() },
  User: { count: jest.fn() },
  Branch: { count: jest.fn() },
  Business: {},
  sequelize: {},
}));
jest.mock('../services/subscriptionNotifier.service', () => ({ notify: jest.fn() }));

const { Subscription, User, Branch } = require('../../../models');
const Access = require('../services/subscriptionAccess.service');
const { dueAlert, wantedFields } = require('../jobs/subscriptionExpiry.job');
const { today, addDays, describeAccess } = require('../utils/period');

const starter = {
  uuid: 'p1', name: 'Starter', plan_type: 'paid', billing_cycle: 'monthly', grace_period_days: 7,
  max_users: 2, max_branches: 1, feature_config: { modules: 'core', reports: 'basic', ai_monthly_tokens: 200000 },
};
/** A subscription that ends in `days` days (negative: ended). */
const sub = (days, extra = {}) => ({
  uuid: 's1', status: 'active', end_date: addDays(today(), days), created_at: new Date(), plan: starter, ...extra,
});
const staff = { uuid: 'u1', business_uuid: 'b1' };

describe('signing in', () => {
  it.each([[10], [0], [-1], [-7]])('is allowed when the end is in %i days', async (days) => {
    Subscription.findAll.mockResolvedValue([sub(days)]);
    await expect(Access.assertMaySignIn(staff)).resolves.toBeUndefined();
  });

  it('is refused for everybody of the business after the grace period', async () => {
    Subscription.findAll.mockResolvedValue([sub(-8)]);
    await expect(Access.assertMaySignIn(staff)).rejects.toMatchObject({ statusCode: 403, errorCode: 'SUBSCRIPTION_ENDED' });
  });

  it('is always allowed for the platform, and before the first subscription', async () => {
    Subscription.findAll.mockResolvedValue([sub(-8)]);
    await expect(Access.assertMaySignIn({ uuid: 'admin', business_uuid: null })).resolves.toBeUndefined();
    Subscription.findAll.mockResolvedValue([]);
    await expect(Access.assertMaySignIn(staff)).resolves.toBeUndefined();
  });
});

describe('the subscription that counts', () => {
  it('ignores waiting payments and replaced plans', () => {
    const old = sub(-30, { uuid: 'old' });
    const rows = [old, sub(300, { uuid: 'wait', status: 'suspended' }), sub(300, { uuid: 'gone', status: 'cancelled', metadata: { replaced_by: 'x' } })];
    expect(Access.pickCurrent(rows)).toBe(old);
  });
});

describe('limits and modules', () => {
  beforeEach(() => Subscription.findAll.mockResolvedValue([sub(20)]));

  it('refuses the third user and the second branch of Starter', async () => {
    User.count.mockResolvedValue(1);
    Branch.count.mockResolvedValue(0);
    await expect(Access.assertRoomForUser('b1')).resolves.toBeUndefined();
    await expect(Access.assertRoomForBranch('b1')).resolves.toBeUndefined();
    User.count.mockResolvedValue(2);
    Branch.count.mockResolvedValue(1);
    await expect(Access.assertRoomForUser('b1')).rejects.toMatchObject({ errorCode: 'PLAN_LIMIT_REACHED' });
    await expect(Access.assertRoomForBranch('b1')).rejects.toMatchObject({ errorCode: 'PLAN_LIMIT_REACHED' });
  });

  it('prefers limits agreed with the business, null is without limit', async () => {
    User.count.mockResolvedValue(50);
    Subscription.findAll.mockResolvedValue([sub(20, { metadata: { limits: { max_users: null } } })]);
    await expect(Access.assertRoomForUser('b1')).resolves.toBeUndefined();
  });

  it('refuses a plan that is too small', async () => {
    User.count.mockResolvedValue(5);
    Branch.count.mockResolvedValue(1);
    await expect(Access.assertFits('b1', starter)).rejects.toMatchObject({ errorCode: 'PLAN_TOO_SMALL' });
  });

  it('leaves out the permissions of modules that are not included', async () => {
    const all = ['BACKEND:RETAIL:SALES:CREATE', 'BACKEND:RETAIL:INSTALLMENT:READ', 'BACKEND:OVERVIEW:DAILY_ANALYTICS:READ', 'BACKEND:OVERVIEW:DASHBOARD:READ'];
    const access = await Access.getAccess('b1', { fresh: true });
    expect(Access.allowedPermissions(access, all)).toEqual([all[0], all[3]]);
  });
});

describe('reminders', () => {
  const alert = (s) => dueAlert(s, describeAccess(s, s.plan));

  it('come 7, 3, 1 and 0 days before, and once for days in between', () => {
    expect([8, 7, 5, 4, 3, 2, 1, 0].map((d) => alert(sub(d))?.key ?? null)).toEqual([
      null, 'end:7', 'end:7', 'end:7', 'end:3', 'end:3', 'end:1', 'end:0',
    ]);
  });

  it('come every day of the grace period and once at the block', () => {
    expect(alert(sub(-1))).toMatchObject({ key: `grace:${today()}`, priority: 'CRITICAL', title: 'Grace period: 6 days left' });
    expect(alert(sub(-7)).title).toBe('Last day of the grace period');
    expect(alert(sub(-8)).key).toBe('blocked');
  });

  it('keep the stored status in step', () => {
    const wanted = (s) => wantedFields(s, describeAccess(s, s.plan))?.status;
    expect([wanted(sub(5)), wanted(sub(-2)), wanted(sub(-9)), wanted(sub(-9, { status: 'cancelled' }))]).toEqual([
      'active', 'past_due', 'expired', undefined,
    ]);
  });
});
