'use strict';
/**
 * Calendar effects and planted situations. These are the "known answers" to test reports and
 * AI features against; README.md lists them in plain words.
 */
const E = {
  rice: { costFrom: '2026-09-01', priceFrom: '2026-09-15', cost: 1.12, price: 1.06 },
  oil: { costFrom: '2026-05-01', priceFrom: '2026-05-10', cost: 0.92, price: 0.97 },
  milkShortage: ['2026-06-08', '2026-06-28'],
  launch: '2026-05-01',
  snackPromo: ['2026-07-20', '2026-07-26'],
  competitor: '2026-08-10', // opens next to the Galle branch
  galleCampaign: '2026-10-15',
  powerCut: '2026-06-17', // Colombo closes at 14:00
  flood: ['2026-11-08', '2026-11-09'], // Negombo: half day, then closed
  bakeryOverorder: '2026-06-01', // Galle orders too much bread
  refundFraud: '2026-07-15', // negombo.cashier3
  duplicateOrder: '2026-10-06', // Colombo receives and pays the same order twice
};
const between = (d, a, b) => d >= a && d <= b;
const DAY = 86400000;
const dow = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
const fullMoon = (date) => {
  const age = (Date.parse(`${date}T12:00:00Z`) - Date.parse('2026-01-03T10:03:00Z')) / DAY;
  const r = ((age % 29.530588) + 29.530588) % 29.530588;
  return Math.min(r, 29.530588 - r) <= 0.5;
};

/** What a manager can foresee: weekday, payday and festivals. 0 = closed. */
function calendar(date) {
  const md = date.slice(5);
  const dom = +date.slice(8);
  if (md === '04-14') return 0; // New Year's Day, shops closed
  let f = [1.25, 0.88, 0.86, 0.9, 0.95, 1.12, 1.36][dow(date)];
  f *= dom >= 25 ? 1.14 : dom <= 5 ? 1.08 : dom >= 15 && dom <= 22 ? 0.93 : 1;
  if (between(md, '12-18', '12-24')) f *= 1.35;
  if (md === '12-25') f *= 0.6;
  if (between(md, '12-30', '12-31')) f *= 1.25;
  if (between(md, '01-12', '01-14')) f *= 1.12;
  if (between(md, '04-06', '04-12')) f *= 1.45;
  if (md === '04-13') f *= 0.5;
  if (between(md, '04-15', '04-16')) f *= 0.45;
  return f;
}
/** What nobody planned for: growth, competition and incidents. */
function shock(bi, date, progress) {
  let f = [1 + 0.08 * progress, 0.95 + 0.28 * progress, 1 + 0.05 * progress][bi];
  if (bi === 2 && date >= E.competitor) f *= date >= E.galleCampaign ? 0.9 : 0.76;
  if (bi === 1 && date === E.flood[1]) f = 0;
  if (bi === 1 && date === E.flood[0]) f *= 0.45;
  return f;
}
const closingHour = (bi, date) => (bi === 0 && date === E.powerCut ? 14 : 22);

/** Demand multiplier of one product on one day. */
function season(p, date, progress) {
  const md = date.slice(5);
  const m = +date.slice(5, 7);
  switch (p.tag) {
    case 'heat': return m === 3 || m === 4 || m === 5 ? 1.45 : m === 2 || m === 8 ? 1.15 : m >= 10 || m === 6 ? 0.85 : 1;
    case 'xmas': return between(md, '12-01', '12-25') ? 9 : between(md, '11-15', '11-30') ? 3 : 0.08;
    case 'festive': return between(md, '12-10', '12-31') ? 2.6 : between(md, '04-05', '04-13') ? 2 : between(md, '11-05', '11-10') ? 1.6 : 0.85;
    case 'avurudu': return between(md, '04-01', '04-13') ? 4.5 : between(md, '03-20', '03-31') ? 1.8 : 0.85;
    case 'ramadan': return between(date, '2026-02-17', '2026-03-20') ? 5 : 0.7;
    case 'valentine': return between(md, '02-10', '02-14') ? 4.5 : between(md, '12-15', '12-31') ? 1.8 : 1;
    case 'party': return between(md, '12-20', '12-31') ? 2.3 : dow(date) === 6 || dow(date) === 0 ? 1.25 : 0.9;
    case 'school': return m === 8 || m === 12 ? 0.75 : 1.08;
    case 'schoolstart': return between(md, '01-01', '01-20') ? 4.5 : between(md, '04-18', '04-26') ? 1.8 : 0.7;
    case 'monsoon': return m === 5 || m === 6 || m === 10 || m === 11 ? 1.9 : 0.75;
    case 'mango': return between(md, '05-01', '07-31') ? 2.2 : 0.6;
    case 'meat': return fullMoon(date) ? 0.4 : dow(date) === 0 || dow(date) === 6 ? 1.2 : 0.95;
    case 'applianceheat': return m >= 2 && m <= 5 ? 2.2 : 0.7;
    case 'appliance': return m === 12 || m === 4 ? 1.7 : 0.9;
    case 'snack': return between(date, ...E.snackPromo) ? 2.2 : 1;
    case 'launch': return date < E.launch ? 0 : 0.3 + Math.min(1.5, ((Date.parse(date) - Date.parse(E.launch)) / DAY / 120) * 1.5);
    case 'decline': return 1.35 - progress;
    default: return 1;
  }
}
module.exports = { E, between, calendar, shock, season, closingHour, fullMoon };
