export type BlockFormat = 'text' | 'num' | 'money' | 'pct' | 'date';
export type CellValue = string | number | null;

export interface MetricsBlock {
  type: 'metrics';
  title: string;
  items: { key: string; label: string; value: number; format: BlockFormat; previous?: number; change?: number | null }[];
}
export interface TableBlock {
  type: 'table';
  title: string;
  columns: { key: string; label: string; format: BlockFormat }[];
  rows: Record<string, CellValue>[];
  total: number;
}
export interface ChartBlock {
  type: 'chart';
  title: string;
  chart: 'bar' | 'line';
  x: string;
  series: { key: string; label: string }[];
  format: BlockFormat;
  rows: Record<string, CellValue>[];
}
export interface AlertsBlock {
  type: 'alerts';
  title: string;
  items: { priority: Priority; category: string; text: string }[];
}
export interface ActionsBlock {
  type: 'actions';
  title: string;
  ids: string[];
}
export type Block = MetricsBlock | TableBlock | ChartBlock | AlertsBlock | ActionsBlock;
export type Priority = 'high' | 'medium' | 'low';

/** Which dates and branches the figures cover. `from` is null for "as of today" figures. */
export interface Source {
  tool: string;
  from: string | null;
  to: string | null;
  as_of: string;
  branch: string | null;
  branches: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  blocks?: Block[];
  sources?: Source[];
  suggestions?: string[];
  notice?: string | null;
  usage?: { input_tokens: number; cached_input_tokens: number; output_tokens: number; from_cache: boolean };
  error?: string;
  /** Saved on the server, so it can be rated. */
  saved?: boolean;
}

export interface AiStatus {
  enabled: boolean;
  explanations_available: boolean;
  language: AiLanguage;
  style: AiStyle;
  branches: { uuid: string; name: string }[];
  questions: { tool: string; text: string }[];
  reports: string[];
  monthly_limit: { tokens: number; used_pct: number | null };
}
export interface AiProviderOption {
  id: string;
  label: string;
  cost: 'free' | 'paid';
  about: string;
  privacy: string;
  key_url: string;
  model: string;
  needs_key: boolean;
  /** The installation already has a key (Ollama: an address) for it */
  on_server: boolean;
}
export interface AiProviderSettings {
  selected: string;
  model: string | null;
  key_hint: string | null;
  default_label: string | null;
  can_store_keys: boolean;
  providers: AiProviderOption[];
}

export type AiLanguage = 'Auto' | 'English' | 'Tamil' | 'Sinhala';
export type AiStyle = 'Short' | 'Detailed';

export interface Conversation {
  id: string;
  title: string;
  updated_at: string;
}

export interface Insight {
  id: string;
  kind: string;
  category: string;
  priority: Priority;
  status: 'open' | 'done' | 'dismissed';
  branch: string | null;
  branch_id: string | null;
  can_prepare_order: boolean;
  text: string;
}

/** Something the assistant prepared. Nothing happens until a person approves it. */
export interface AiAction {
  id: string;
  type: ActionType;
  status: 'pending' | 'running' | 'done' | 'failed' | 'rejected' | 'cancelled' | 'replaced' | 'expired' | 'unclear';
  title: string;
  effect: string;
  amount: number;
  columns: { key: string; label: string; format: BlockFormat }[];
  quantity_label: string;
  lines: ({ index: number; product: string; quantity: number; unit_cost: number } & Record<string, CellValue>)[];
  requested_by: string;
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
  expires_at: string;
  note: string | null;
  reference: string | null;
  error: string | null;
  can_approve: boolean;
  can_cancel: boolean;
}
export type ActionType = 'purchase_order' | 'stock_transfer' | 'expired_write_off';

export interface AiUsage {
  days: number;
  totals: {
    questions: number;
    conversations: number;
    input_tokens: number;
    cached_input_tokens: number;
    output_tokens: number;
    estimated_cost: number;
    answered_from_cache: number;
    failed: number;
    average_response_ms: number;
  };
  daily: { date: string; questions: number; tokens: number; estimated_cost: number }[];
  models: { model: string; questions: number; tokens: number; estimated_cost: number }[];
  tools: { tool: string; calls: number; not_successful: number; average_ms: number }[];
  month: { tokens: number; limit: number };
}

/** What an explanation is about. The server loads the figures itself. */
export interface ExplainView {
  screen: string;
  from: string;
  to: string;
  group_by: 'day' | 'week' | 'month';
  branch_id: string | null;
}
export interface ExplainRequest extends ExplainView {
  section: string | null;
  cached_only?: boolean;
  refresh?: boolean;
}
export interface Explanation {
  text: string;
  written_at: string | null;
  from_cache: boolean;
  notice: string | null;
}

export interface StockPlanItem {
  kind: 'order' | 'transfer' | 'expired' | 'expiring' | 'not_selling';
  /** Null when the user may not prepare it, or when there is nothing to prepare. */
  action: ActionType | null;
  title: string;
  text: string;
  count: number;
  value: number;
  lines: {
    product: string;
    branch: string | null;
    from?: string;
    quantity: number;
    value: number;
    on_hand?: number;
    days_left?: number | null;
    expiry_date?: string;
  }[];
}
export interface StockPlan {
  as_of: string;
  items: StockPlanItem[];
}
