/**
 * What a hire-purchase customer owes today, and how a payment is divided.
 *
 * Rules:
 *  - An instalment not paid on its due date is in arrears. After the free days it earns simple
 *    daily interest on the unpaid part: unpaid x monthly rate / 30 per day. Interest never earns
 *    interest. The special tax is a percentage of that interest.
 *  - Money settles the oldest instalment first, and within it the tax, the interest, then the
 *    instalment. So arrears are always completed before this month.
 *  - What is left over reduces the next instalments.
 *
 * Pure functions, calculated in cents.
 */

const DAY_MS = 86400000;
const INTEREST_DAYS_PER_MONTH = 30;

const toCents = (v) => Math.round(Number(v || 0) * 100);
const toAmount = (cents) => cents / 100;
const dayNumber = (date) => Math.floor(Date.parse(`${String(date).slice(0, 10)}T00:00:00Z`) / DAY_MS);

/** Date (YYYY-MM-DD) in the time zone of the business. */
function dateIn(timeZone, now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
  } catch (_e) {
    return now.toISOString().slice(0, 10);
  }
}

/**
 * Adds to every unpaid instalment what it owes on `today`. All amounts are in cents.
 * @param {Array}  payments rows of installment_payments
 * @param {string} today    YYYY-MM-DD
 * @param {{ monthlyRate: number, taxRate: number, freeDays: number }} rules  rates in percent
 */
function openInstallments(payments, today, rules) {
  const now = dayNumber(today);
  return payments
    .filter((p) => p.status !== 'paid')
    .sort((a, b) => a.payment_number - b.payment_number)
    .map((p) => {
      const due = dayNumber(p.due_date);
      const left = Math.max(0, toCents(p.amount) - toCents(p.paid_amount));
      const from = Math.max(due + rules.freeDays, p.interest_upto ? dayNumber(p.interest_upto) : 0);
      const days = Math.max(0, now - from);
      const newInterest = Math.round((left * rules.monthlyRate * days) / 100 / INTEREST_DAYS_PER_MONTH);
      const newTax = Math.round((newInterest * rules.taxRate) / 100);
      return {
        uuid: p.uuid,
        number: p.payment_number,
        due_date: p.due_date,
        overdue_days: Math.max(0, now - due),
        when: now > due ? 'arrears' : p.due_date.slice(0, 7) === today.slice(0, 7) ? 'this_month' : 'later',
        left,
        newInterest,
        newTax,
        interest: toCents(p.arrears_interest) - toCents(p.arrears_interest_paid) + newInterest,
        tax: toCents(p.arrears_tax) - toCents(p.arrears_tax_paid) + newTax,
      };
    });
}

const owed = (i) => i.left + i.interest + i.tax;
const sum = (rows, pick) => rows.reduce((s, r) => s + pick(r), 0);

/** Totals of a contract, in money. */
function summarize(open) {
  const only = (when) => open.filter((i) => i.when === when);
  const arrears = only('arrears');
  const thisMonth = sum(only('this_month'), owed);
  return {
    arrears_count: arrears.length,
    overdue_days: Math.max(0, ...arrears.map((i) => i.overdue_days)),
    arrears: toAmount(sum(arrears, (i) => i.left)),
    interest: toAmount(sum(arrears, (i) => i.interest)),
    tax: toAmount(sum(arrears, (i) => i.tax)),
    this_month: toAmount(thisMonth),
    due_now: toAmount(sum(arrears, owed) + thisMonth),
    total_left: toAmount(sum(open, owed)),
  };
}

/**
 * Divides `amount` (money) over the open instalments, oldest first.
 * The caller makes sure that it is not more than everything that is left.
 */
function allocate(open, amount) {
  let rest = toCents(amount);
  const take = (max) => {
    const part = Math.min(rest, max);
    rest -= part;
    return part;
  };
  const lines = [];
  for (const i of open) {
    if (rest <= 0) break;
    const tax = take(i.tax);
    const interest = take(i.interest);
    const principal = take(i.left);
    lines.push({
      uuid: i.uuid,
      number: i.number,
      due_date: i.due_date,
      when: i.when,
      tax: toAmount(tax),
      interest: toAmount(interest),
      principal: toAmount(principal),
      still_open: toAmount(owed(i) - tax - interest - principal),
    });
  }
  const total = (key, rows = lines) => toAmount(sum(rows, (l) => toCents(l[key])));
  return {
    lines,
    principal: total('principal'),
    interest: total('interest'),
    tax: total('tax'),
    /** Part that reduces instalments of coming months */
    advance: total('principal', lines.filter((l) => l.when === 'later')),
  };
}

module.exports = { dateIn, openInstallments, summarize, allocate, toCents, toAmount, owed };
