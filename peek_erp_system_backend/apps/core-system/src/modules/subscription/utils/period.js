'use strict';

/**
 * Date rules of subscriptions. Days are 'YYYY-MM-DD' strings on the calendar of the business
 * (Sri Lanka), so nothing shifts by a day around midnight or between server time zones.
 *
 *   end_date            last paid day, the subscription works normally on that day
 *   end_date + grace    last day of the grace period, the system still works on that day
 *   after that          blocked
 */

const { ACCESS_STATE, SUBSCRIPTION_STATUS, BILLING_CYCLE } = require('../constants/subscription.constants');

const TIME_ZONE = process.env.SUBSCRIPTION_TIMEZONE || 'Asia/Colombo';
const DAY_MS = 86_400_000;
const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The day of a date. DATEONLY values are already days and stay as they are. */
function toDay(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return formatter.format(new Date(value));
}

const today = () => toDay(new Date());
const ms = (day) => Date.parse(`${day}T00:00:00Z`);
const addDays = (day, n) => new Date(ms(day) + n * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((ms(to) - ms(from)) / DAY_MS);
/** A day as a timestamp that is the same day in every usual time zone. */
const asTimestamp = (day) => new Date(`${day}T12:00:00Z`);

function isDay(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(ms(value)) &&
    new Date(ms(value)).toISOString().slice(0, 10) === value
  );
}

/** `anchor` is the wanted day of the month: 31 Jan -> 28 Feb -> 31 Mar, not 28 Mar. */
function addMonths(day, months, anchor = Number(day.slice(8))) {
  const [y, m] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(anchor, last))).toISOString().slice(0, 10);
}

/** End of `periods` paid periods, or null for plans whose dates are agreed individually. */
function addCycle(day, billingCycle, periods = 1, anchor = undefined) {
  if (billingCycle === BILLING_CYCLE.MONTHLY) return addMonths(day, periods, anchor);
  if (billingCycle === BILLING_CYCLE.YEARLY) return addMonths(day, 12 * periods, anchor);
  return null;
}

/** "14 January 2027" */
const readable = (day) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(ms(day));

/** Days before the end on which to remind. The first one also decides when "ending soon" starts. */
const reminderDays = (billingCycle) =>
  !billingCycle || billingCycle === BILLING_CYCLE.MONTHLY ? [7, 3, 1, 0] : [30, 14, 7, 3, 1, 0];

/**
 * What a subscription allows on a day. Uses only the dates, so it is right at any moment,
 * also when the hourly job has not run yet.
 */
function describeAccess(sub, plan, day = today()) {
  const open = {
    state: ACCESS_STATE.ACTIVE,
    end_date: null,
    grace_ends_on: null,
    days_left: null,
    grace_days_left: null,
    cancelled: false,
  };
  if (!sub) return { ...open, state: ACCESS_STATE.NONE };

  const cancelled = sub.status === SUBSCRIPTION_STATUS.CANCELLED;
  const end = toDay(sub.end_date) || (cancelled ? toDay(sub.cancelled_at) : null);
  if (!end) return { ...open, cancelled, state: cancelled ? ACCESS_STATE.BLOCKED : open.state }; // no end agreed

  const planned = addDays(end, cancelled ? 0 : Math.max(0, plan?.grace_period_days || 0));
  // Once the grace period has started its end is fixed, later changes of the plan do not move it
  const fixed = cancelled ? null : toDay(sub.grace_period_ends_at);
  const graceEnd = fixed && fixed >= end ? fixed : planned;
  const left = daysBetween(day, end);
  const base = { ...open, cancelled, end_date: end, grace_ends_on: graceEnd };

  if (left >= 0) {
    const soon = left <= reminderDays(plan?.billing_cycle)[0];
    return { ...base, state: soon ? ACCESS_STATE.ENDING_SOON : ACCESS_STATE.ACTIVE, days_left: left };
  }
  if (day <= graceEnd) {
    return { ...base, state: ACCESS_STATE.GRACE, days_left: 0, grace_days_left: daysBetween(day, graceEnd) };
  }
  return { ...base, state: ACCESS_STATE.BLOCKED, days_left: 0, grace_days_left: 0 };
}

/** Price of one day, to carry paid days over to another plan. */
function dailyPrice({ price, billing_cycle: cycle, start_date: start, end_date: end }) {
  let days = start && end ? daysBetween(toDay(start), end) : 0;
  if (cycle === BILLING_CYCLE.MONTHLY) days = 30;
  if (cycle === BILLING_CYCLE.YEARLY) days = 365;
  return days > 0 ? Number(price || 0) / days : 0;
}

/**
 * The period a payment buys.
 *  - same plan (also monthly <-> yearly) while it still works: continues at the old end, so paying
 *    early loses nothing and days of grace are not free
 *  - after a block, or the first time: starts today
 *  - another plan: starts today, and days that were already paid are exchanged for days of the
 *    new plan of the same value
 *
 * @param {object|null} current { access, name, plan_type, billing_cycle, price, start_date, trial }
 * @param {object} next { name, plan_type, billing_cycle, price }
 */
function nextPeriod(current, next, { periods = 1, day = today() } = {}) {
  const usable = current && ![ACCESS_STATE.NONE, ACCESS_STATE.BLOCKED].includes(current.access.state);
  const end = usable ? current.access.end_date : null;
  if (end && current.name === next.name && current.plan_type === next.plan_type) {
    // Keep the day of the month of the first period when a short month had moved the end
    const first = Number((toDay(current.start_date) || end).slice(8));
    const follows = addMonths(`${end.slice(0, 7)}-01`, 0, first) === end;
    return {
      start: end,
      end: addCycle(end, next.billing_cycle, periods, follows ? first : undefined),
      continues: true,
    };
  }
  let until = addCycle(day, next.billing_cycle, periods);
  if (until && end && !current.trial) {
    const perDay = dailyPrice(next);
    const left = Math.max(0, daysBetween(day, end));
    const value = left * dailyPrice({ ...current, end_date: end });
    if (perDay > 0) until = addDays(until, Math.floor(value / perDay + 1e-9));
  }
  return { start: day, end: until, continues: false };
}

module.exports = {
  toDay,
  today,
  isDay,
  addDays,
  addMonths,
  addCycle,
  asTimestamp,
  readable,
  reminderDays,
  describeAccess,
  nextPeriod,
};
