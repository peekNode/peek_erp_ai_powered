const { addMonths, addCycle, describeAccess, nextPeriod, toDay, isDay } = require('../utils/period');

const monthly = { name: 'Starter', plan_type: 'paid', billing_cycle: 'monthly', grace_period_days: 7 };
const sub = { status: 'active', start_date: '2026-12-17', end_date: '2027-01-17' };
const state = (day, s = sub, plan = monthly) => describeAccess(s, plan, day);

describe('what a subscription allows on a day', () => {
  it.each([
    ['2027-01-09', 'active', 8],
    ['2027-01-10', 'ending_soon', 7],
    ['2027-01-17', 'ending_soon', 0],
    ['2027-01-18', 'grace', 0],
    ['2027-01-24', 'grace', 0],
    ['2027-01-25', 'blocked', 0],
  ])('%s: %s', (day, expected, left) => {
    expect(state(day)).toMatchObject({ state: expected, days_left: left, grace_ends_on: '2027-01-24' });
  });

  it('counts the days of grace down to the last one', () => {
    expect(state('2027-01-18').grace_days_left).toBe(6);
    expect(state('2027-01-24').grace_days_left).toBe(0);
  });

  it('does not depend on the stored status', () => {
    for (const status of ['active', 'past_due', 'expired', 'trialing']) {
      expect(state('2027-01-20', { ...sub, status }).state).toBe('grace');
    }
  });

  it('blocks on the next day without a grace period, and after a cancellation', () => {
    expect(state('2027-01-18', sub, { ...monthly, grace_period_days: 0 }).state).toBe('blocked');
    const cancelled = { ...sub, status: 'cancelled' };
    expect(state('2027-01-17', cancelled).state).toBe('ending_soon');
    expect(state('2027-01-18', cancelled).state).toBe('blocked');
  });

  it('keeps the end of a grace period that has started when the plan changes', () => {
    const started = { ...sub, grace_period_ends_at: new Date('2027-01-24T12:00:00Z') };
    expect(state('2027-01-24', started, { ...monthly, grace_period_days: 0 }).state).toBe('grace');
  });

  it('never ends without an end date, and knows businesses without a subscription', () => {
    expect(state('2040-01-01', { ...sub, end_date: null }).state).toBe('active');
    expect(state('2027-01-01', null).state).toBe('none');
  });

  it('warns a month ahead for a yearly plan', () => {
    const yearly = { ...monthly, billing_cycle: 'yearly' };
    expect(state('2026-12-18', sub, yearly).state).toBe('ending_soon');
    expect(state('2026-12-17', sub, yearly).state).toBe('active');
  });
});

describe('periods', () => {
  it('uses calendar months', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2027-02-28', 1, 31)).toBe('2027-03-31');
    expect(addMonths('2026-12-17', 1)).toBe('2027-01-17');
    expect(addCycle('2028-02-29', 'yearly')).toBe('2029-02-28');
    expect(addCycle('2027-01-01', 'custom')).toBeNull();
  });

  it('uses the day in Sri Lanka', () => {
    expect(toDay(new Date('2027-01-17T18:29:00Z'))).toBe('2027-01-17');
    expect(toDay(new Date('2027-01-17T18:31:00Z'))).toBe('2027-01-18');
    expect(isDay('2027-02-30')).toBe(false);
  });

  const running = (day, extra = {}) => ({
    ...monthly, price: 5000, start_date: sub.start_date, access: state(day), ...extra,
  });
  const starter = { ...monthly, price: 5000 };
  const professional = { ...monthly, name: 'Professional', price: 10000 };

  it('continues at the old end: early payment loses nothing, grace is not free', () => {
    for (const day of ['2027-01-05', '2027-01-20']) {
      expect(nextPeriod(running(day), starter, { day })).toEqual({ start: '2027-01-17', end: '2027-02-17', continues: true });
    }
  });

  it('returns to the 31st after a short month', () => {
    const s = { ...sub, start_date: '2027-01-31', end_date: '2027-02-28' };
    const current = running('2027-02-20', { start_date: s.start_date, access: state('2027-02-20', s) });
    expect(nextPeriod(current, starter, { day: '2027-02-20' }).end).toBe('2027-03-31');
  });

  it('starts today after a block or for the first time', () => {
    const day = '2027-03-01';
    expect(nextPeriod(running(day), starter, { day })).toEqual({ start: day, end: '2027-04-01', continues: false });
    expect(nextPeriod(null, starter, { day }).end).toBe('2027-04-01');
  });

  it('exchanges paid days when the plan changes, but not trial days', () => {
    const day = '2027-01-07'; // 10 days left
    expect(nextPeriod(running(day), professional, { day }).end).toBe('2027-02-12'); // worth 5
    expect(nextPeriod(running(day, { name: 'Professional', price: 10000 }), starter, { day }).end).toBe('2027-02-27'); // worth 20
    expect(nextPeriod(running(day, { trial: true }), professional, { day }).end).toBe('2027-02-07');
  });

  it('continues when the same plan is paid by the year', () => {
    const day = '2027-01-07';
    expect(nextPeriod(running(day), { ...starter, billing_cycle: 'yearly', price: 50000 }, { day }).end).toBe('2028-01-17');
  });
});
