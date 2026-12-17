'use strict';

/** What the plan of the business allows. The API gateway sets the header, the browser cannot. */
function planOf(req) {
  try {
    const plan = JSON.parse(req.headers?.['x-plan'] || '{}');
    return { name: plan.name || null, reports: plan.reports || 'advanced', ai_monthly_tokens: plan.ai_monthly_tokens ?? null };
  } catch {
    return { name: null, reports: 'advanced', ai_monthly_tokens: null };
  }
}

module.exports = { planOf };
