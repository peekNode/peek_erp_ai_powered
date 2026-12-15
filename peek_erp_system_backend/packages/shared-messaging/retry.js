const RETRY_DELAYS = [10000, 60000, 300000]; // 10s, 1m, 5m
const MAX_RETRIES = RETRY_DELAYS.length;

function getRetryDelay(attempt) {
  return RETRY_DELAYS[attempt] || RETRY_DELAYS[RETRY_DELAYS.length - 1];
}

module.exports = { RETRY_DELAYS, MAX_RETRIES, getRetryDelay };
