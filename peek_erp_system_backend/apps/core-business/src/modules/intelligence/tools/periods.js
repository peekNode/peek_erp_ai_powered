'use strict';

/**
 * Named periods → exact dates in the shop's timezone, each with a comparable earlier
 * period: this month is compared with the same days of last month, not with all of it.
 */

const DAY = 86_400_000;
const PERIODS = [
  'today',
  'yesterday',
  'this_week',
  'last_week',
  'this_month',
  'last_month',
  'last_7_days',
  'last_30_days',
  'last_90_days',
  'last_365_days',
];

const toDate = (iso) => new Date(`${iso}T00:00:00Z`);
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (day, n) => iso(new Date(toDate(day).getTime() + n * DAY));
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / DAY) + 1;
const isIsoDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && iso(new Date(`${s}T00:00:00Z`)) === s;

function addMonths(day, n) {
  const d = toDate(day);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d.getUTCDate(), last));
  return iso(target);
}

/** Today's date in a timezone, as YYYY-MM-DD. */
function today(timezone = 'Asia/Colombo', now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(now);
}

/** @returns {{ from, to, prevFrom, prevTo, days, includesToday, name }} inclusive dates */
function resolvePeriod({ period, from, to } = {}, day) {
  const make = (name, f, t, pf, pt) => ({
    name,
    from: f,
    to: t,
    prevFrom: pf,
    prevTo: pt,
    days: daysBetween(f, t),
    includesToday: t >= day,
  });

  if (from || to) {
    const end = to && to < day ? to : day;
    const start = from && from <= end ? from : end;
    const days = daysBetween(start, end);
    return make('custom', start, end, addDays(start, -days), addDays(start, -1));
  }

  const rolling = (name, n) =>
    make(name, addDays(day, 1 - n), day, addDays(day, 1 - 2 * n), addDays(day, -n));
  const weekday = (toDate(day).getUTCDay() + 6) % 7; // Monday = 0
  const monday = addDays(day, -weekday);
  const monthStart = `${day.slice(0, 8)}01`;

  switch (period) {
    case 'today':
      return make(period, day, day, addDays(day, -7), addDays(day, -7));
    case 'yesterday':
      return make(period, addDays(day, -1), addDays(day, -1), addDays(day, -8), addDays(day, -8));
    case 'this_week':
      return make(period, monday, day, addDays(monday, -7), addDays(day, -7));
    case 'last_week':
      return make(period, addDays(monday, -7), addDays(monday, -1), addDays(monday, -14), addDays(monday, -8));
    case 'last_month': {
      const f = addMonths(monthStart, -1);
      return make(period, f, addDays(monthStart, -1), addMonths(monthStart, -2), addDays(f, -1));
    }
    case 'last_7_days':
      return rolling(period, 7);
    case 'last_30_days':
      return rolling(period, 30);
    case 'last_90_days':
      return rolling(period, 90);
    case 'last_365_days':
      return rolling(period, 365);
    case 'this_month':
    default:
      return make('this_month', monthStart, day, addMonths(monthStart, -1), addMonths(day, -1));
  }
}

module.exports = { PERIODS, resolvePeriod, today, addDays, addMonths, daysBetween, isIsoDay };
