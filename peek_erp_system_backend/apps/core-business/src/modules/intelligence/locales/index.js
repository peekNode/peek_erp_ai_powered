'use strict';

const LOCALES = { en: require('./en.json'), ta: require('./ta.json'), si: require('./si.json') };
const NAMES = { English: 'en', Tamil: 'ta', Sinhala: 'si' };

const num = (v) =>
  Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : 1 });
const money = (v, currency) => `${currency} ${Math.round(v || 0).toLocaleString('en-US')}`;
const pct = (v) => `${num(v)}%`;

const lookup = (lang, key) => key.split('.').reduce((o, k) => o?.[k], LOCALES[lang]);

/** Text for a key with {name}, {name:money}, {name:num} or {name:pct} filled in. English if missing. */
function t(lang, key, params = {}, currency = 'LKR') {
  const text = lookup(lang, key) ?? lookup('en', key) ?? key;
  if (typeof text !== 'string') return text;
  return text.replace(/\{(\w+)(?::(\w+))?\}/g, (_m, name, format) => {
    const v = params[name];
    if (v === undefined || v === null) return '';
    if (format === 'money') return money(v, currency);
    if (format === 'num') return num(v);
    if (format === 'pct') return pct(v);
    return String(v);
  });
}

const label = (lang, key) =>
  LOCALES[lang]?.labels?.[key] ?? LOCALES.en.labels[key] ?? key.replace(/_/g, ' ');

const valueLabel = (lang, value) => LOCALES[lang]?.values?.[value] ?? LOCALES.en.values[value] ?? value;

/** The script a text is written in: 'ta', 'si' or 'en'. */
function detectLanguage(text) {
  const ta = (text.match(/[஀-௿]/g) || []).length;
  const si = (text.match(/[඀-෿]/g) || []).length;
  if (!ta && !si) return 'en';
  return ta >= si ? 'ta' : 'si';
}

module.exports = { t, label, valueLabel, num, money, pct, detectLanguage, NAMES };
