'use strict';

const fs = require('fs');
const path = require('path');

const cache = new Map();

/** Text of prompts/<name>.txt. Re-read in development so wording can be tuned live. */
function load(name) {
  if (process.env.NODE_ENV === 'production' && cache.has(name)) return cache.get(name);
  const text = fs.readFileSync(path.join(__dirname, `${name}.txt`), 'utf8').trim();
  cache.set(name, text);
  return text;
}

/** Fill {{placeholders}} in one pass, so braces inside a value are never expanded. */
function render(name, values) {
  return load(name)
    .replace(/\{\{(\w+)\}\}/g, (_m, key) => values[key] ?? '')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

module.exports = { load, render };
