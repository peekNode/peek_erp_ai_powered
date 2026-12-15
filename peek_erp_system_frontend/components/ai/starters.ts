import type { AiStatus } from '@/types/ai.types';

/** Questions that fit the page the user is on, by backend tool name. */
const BY_PAGE: [RegExp, string[]][] = [
  [/^\/(inventory|products)/, ['get_reorder_suggestions', 'prepare_action', 'get_stock_risks', 'get_product_sales', 'get_forecast']],
  [/^\/(purchases|suppliers)/, ['prepare_action', 'get_reorder_suggestions', 'get_purchases', 'get_outstanding_payments']],
  [/^\/(finance|installments)/, ['get_profit_loss', 'get_cash_flow', 'get_outstanding_payments']],
  [/^\/customers/, ['get_customers', 'get_outstanding_payments']],
  [/^\/users/, ['get_staff_activity']],
  [/^\/(analytics|reports)/, ['get_business_report', 'explain_sales_change', 'get_forecast', 'compare_branches']],
];

export function startersFor(status: AiStatus, pathname: string, count = 4): string[] {
  const wanted = BY_PAGE.find(([pattern]) => pattern.test(pathname))?.[1] ?? [];
  const first = wanted.flatMap((tool) => status.questions.filter((q) => q.tool === tool));
  return [...new Set([...first, ...status.questions].map((q) => q.text))].slice(0, count);
}
