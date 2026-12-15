const { dateIn, openInstallments, summarize, allocate } = require('../../../utils/installmentCollection');

const RULES = { monthlyRate: 3, taxRate: 18, freeDays: 0 };
const row = (n, due, extra = {}) => ({ uuid: `p${n}`, payment_number: n, due_date: due, amount: '10000.00', status: 'pending', ...extra });
const schedule = () => [row(3, '2027-01-15'), row(1, '2026-11-15'), row(2, '2026-12-20')];

describe('hire-purchase collection', () => {
  test('arrears earn daily interest and tax on the interest', () => {
    // 30 days late: 3 % of 10,000 = 300, tax 18 % of 300 = 54
    const due = summarize(openInstallments(schedule(), '2026-12-15', RULES));
    expect(due).toEqual({
      arrears_count: 1, overdue_days: 30, arrears: 10000, interest: 300, tax: 54,
      this_month: 10000, due_now: 20354, total_left: 30354,
    });
  });

  test('free days are never charged, also not afterwards', () => {
    const rules = { ...RULES, freeDays: 20 };
    expect(summarize(openInstallments(schedule(), '2026-12-05', rules)).interest).toBe(0);
    expect(summarize(openInstallments(schedule(), '2026-12-15', rules)).interest).toBe(100);
  });

  test('nothing is charged on the due date itself', () => {
    expect(summarize(openInstallments(schedule(), '2026-11-15', RULES)).due_now).toBe(10000);
  });

  test('a small payment goes to tax and interest first, then to the oldest instalment', () => {
    const a = allocate(openInstallments(schedule(), '2026-12-15', RULES), 1354);
    expect(a.lines).toEqual([
      { uuid: 'p1', number: 1, due_date: '2026-11-15', when: 'arrears', tax: 54, interest: 300, principal: 1000, still_open: 9000 },
    ]);
  });

  test('an extra amount reduces the next instalment', () => {
    const a = allocate(openInstallments(schedule(), '2026-12-15', RULES), 23354);
    expect(a.lines.map((l) => [l.number, l.principal, l.still_open])).toEqual([
      [1, 10000, 0], [2, 10000, 0], [3, 3000, 7000],
    ]);
    expect(a).toMatchObject({ principal: 23000, interest: 300, tax: 54, advance: 3000 });
  });

  test('interest continues on the unpaid part from the day of the part payment, without interest on interest', () => {
    const paid = row(1, '2026-11-15', {
      paid_amount: '5000', arrears_interest: '300', arrears_interest_paid: '300', arrears_tax: '54', arrears_tax_paid: '54', interest_upto: '2026-12-15',
    });
    // 10 days on 5,000: 50 and tax 9
    expect(summarize(openInstallments([paid], '2026-12-25', RULES))).toMatchObject({ interest: 50, tax: 9, arrears: 5000, due_now: 5059 });
  });

  test('unpaid interest of an earlier part payment stays owed', () => {
    const paid = row(1, '2026-11-15', {
      paid_amount: '0', arrears_interest: '300', arrears_interest_paid: '46', arrears_tax: '54', arrears_tax_paid: '54', interest_upto: '2026-12-15',
    });
    expect(summarize(openInstallments([paid], '2026-12-15', RULES))).toMatchObject({ interest: 254, tax: 0 });
  });

  test('every cent is divided, whatever the amount', () => {
    const open = openInstallments(schedule(), '2026-12-17', { monthlyRate: 2.7, taxRate: 17.3, freeDays: 1 });
    const { total_left: left } = summarize(open);
    for (const amount of [0.01, 0.1, 33.33, 9999.99, 10260.07, left]) {
      const a = allocate(open, amount);
      expect(Math.round((a.principal + a.interest + a.tax) * 100)).toBe(Math.round(amount * 100));
    }
    expect(allocate(open, left).lines.every((l) => l.still_open === 0)).toBe(true);
  });

  test('the day is the one of the business', () => {
    expect(dateIn('Asia/Colombo', new Date('2026-12-15T19:00:00Z'))).toBe('2026-12-16');
    expect(dateIn('Nowhere/Bad', new Date('2026-12-15T19:00:00Z'))).toBe('2026-12-15');
  });
});
