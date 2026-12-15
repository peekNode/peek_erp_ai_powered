'use strict';

/**
 * Remove contact details and secrets from text before it goes to an AI provider or a log.
 * Tools never select phones, emails or addresses; this covers what people type or store
 * in free-text fields.
 */

const RULES = [
  [/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, '[email]'],
  [/\b(?:sk|pk|key|ghp|xox[a-z])[-_][A-Za-z0-9_-]{16,}\b/g, '[secret]'],
  [/\b(password|passwd|pwd|pin|otp)\s*(is|[:=])\s*\S+/gi, '$1 [secret]'],
  [/(?<![\d.,])(?:\+94|0)[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{4}(?![\d.,]*\d)/g, '[phone]'],
  [/(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g, '[number]'],
];

function redact(text) {
  return RULES.reduce((s, [re, to]) => s.replace(re, to), String(text ?? ''));
}

module.exports = { redact };
