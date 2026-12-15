'use strict';

const TtlCache = require('../assistant/cache');

/** Figures already looked up. Emptied when an approved action changes them. */
const cache = new TtlCache(300);

module.exports = { cache, clearToolCache: () => cache.clear() };
