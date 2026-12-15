-- Peek Intelligence storage. Runs on every start; every statement is repeatable.
-- Business, branch and user rows are not duplicated here: only their uuids are stored.

CREATE SCHEMA IF NOT EXISTS ai;

CREATE TABLE IF NOT EXISTS ai.conversations (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id  UUID NOT NULL,
  user_id      UUID NOT NULL,
  title        VARCHAR(120) NOT NULL,
  context_type VARCHAR(10) NOT NULL DEFAULT 'business' CHECK (context_type IN ('business', 'branch')),
  branch_id    UUID,
  status       VARCHAR(10) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_conversations_owner_idx
  ON ai.conversations (business_id, user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS ai.messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES ai.conversations (id) ON DELETE CASCADE,
  business_id     UUID NOT NULL,
  role            VARCHAR(10) NOT NULL CHECK (role IN ('user', 'assistant')),
  content         TEXT NOT NULL,
  metadata        JSONB NOT NULL DEFAULT '{}',
  token_usage     JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS ai_messages_conversation_idx ON ai.messages (conversation_id, created_at);

CREATE TABLE IF NOT EXISTS ai.tool_executions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id   UUID REFERENCES ai.conversations (id) ON DELETE CASCADE,
  business_id       UUID NOT NULL,
  user_id           UUID NOT NULL,
  tool_name         VARCHAR(60) NOT NULL,
  arguments         JSONB NOT NULL DEFAULT '{}',
  result_summary    JSONB,
  status            VARCHAR(10) NOT NULL CHECK (status IN ('success', 'denied', 'invalid', 'failed')),
  execution_time_ms INTEGER,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_tool_executions_idx ON ai.tool_executions (business_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai.usage_logs (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id         UUID NOT NULL,
  user_id             UUID NOT NULL,
  conversation_id     UUID,
  provider            VARCHAR(20),
  model               VARCHAR(60),
  feature             VARCHAR(30) NOT NULL DEFAULT 'chat',
  status              VARCHAR(20) NOT NULL,
  input_tokens        INTEGER NOT NULL DEFAULT 0,
  cached_input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens       INTEGER NOT NULL DEFAULT 0,
  estimated_cost      NUMERIC(12, 6),
  response_time_ms    INTEGER,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_usage_logs_idx ON ai.usage_logs (business_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai.feedback (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  user_id     UUID NOT NULL,
  message_id  UUID NOT NULL REFERENCES ai.messages (id) ON DELETE CASCADE,
  rating      VARCHAR(10) NOT NULL CHECK (rating IN ('up', 'down')),
  comment     VARCHAR(500),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (message_id, user_id)
);

CREATE TABLE IF NOT EXISTS ai.recommendations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  branch_id   UUID,
  signal_key  VARCHAR(200) NOT NULL, -- same finding = same key, so it is stored once
  category    VARCHAR(20) NOT NULL,
  kind        VARCHAR(40) NOT NULL,
  priority    VARCHAR(10) NOT NULL CHECK (priority IN ('high', 'medium', 'low')),
  evidence    JSONB NOT NULL DEFAULT '{}',
  status      VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'dismissed')),
  updated_by  UUID,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ,
  UNIQUE (business_id, signal_key)
);

-- Something the assistant prepared. Nothing happens until a person approves it; the row then
-- records who decided, what exactly was carried out and the result. Rows are never deleted.
CREATE TABLE IF NOT EXISTS ai.actions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     UUID NOT NULL,
  conversation_id UUID REFERENCES ai.conversations (id) ON DELETE SET NULL,
  requested_by    UUID NOT NULL,
  type            VARCHAR(30) NOT NULL,
  branch_ids      UUID[] NOT NULL,      -- every branch the action touches
  payload         JSONB NOT NULL,       -- as prepared
  approved_lines  JSONB,                -- as approved, after the approver's corrections
  amount          NUMERIC(15, 2) NOT NULL DEFAULT 0,
  fingerprint     VARCHAR(64) NOT NULL, -- same branch, supplier and lines = same draft
  subject         VARCHAR(160) NOT NULL, -- type, branches and supplier: a newer draft replaces the older one
  status          VARCHAR(10) NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'running', 'done', 'failed', 'rejected', 'cancelled', 'replaced')),
  decided_by      UUID,
  decided_at      TIMESTAMPTZ,
  note            VARCHAR(300),
  result          JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at      TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_actions_idx ON ai.actions (business_id, status, created_at DESC);

-- The AI service a business chose. No row = the default of this installation.
CREATE TABLE IF NOT EXISTS ai.provider_settings (
  business_id UUID PRIMARY KEY,
  provider    VARCHAR(20) NOT NULL,
  model       VARCHAR(100),
  secret      TEXT,        -- own key, encrypted (safety/secrets.js)
  key_hint    VARCHAR(4),
  updated_by  UUID NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Explanations of screens, shared by everyone with the same view (the key contains branches,
-- period, language and day).
CREATE TABLE IF NOT EXISTS ai.explanations (
  business_id UUID NOT NULL,
  cache_key   VARCHAR(64) NOT NULL,
  text        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id, cache_key)
);

-- Products bought together, worked out once a day (suggestions/). share: of 1 the part of the
-- buyers of product_id who also took with_product_id. lift: how often compared with chance.
CREATE TABLE IF NOT EXISTS ai.product_pairs (
  business_id     UUID NOT NULL,
  product_id      UUID NOT NULL,
  with_product_id UUID NOT NULL,
  bills           INTEGER NOT NULL,
  share           REAL NOT NULL,
  lift            REAL NOT NULL,
  PRIMARY KEY (business_id, product_id, with_product_id)
);
CREATE TABLE IF NOT EXISTS ai.pair_runs (
  business_id UUID PRIMARY KEY,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- What became of the suggestions at the till.
CREATE TABLE IF NOT EXISTS ai.suggestion_results (
  business_id UUID NOT NULL,
  branch_id   UUID NOT NULL,
  sale_id     UUID NOT NULL,
  product_id  UUID NOT NULL,
  added       BOOLEAN NOT NULL,
  amount      NUMERIC(15, 2) NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id, sale_id, product_id)
);
CREATE INDEX IF NOT EXISTS ai_suggestion_results_idx ON ai.suggestion_results (business_id, created_at DESC);

-- Append-only: who asked for what they may not have, deleted a conversation, and so on.
CREATE TABLE IF NOT EXISTS ai.audit_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  user_id     UUID NOT NULL,
  action      VARCHAR(40) NOT NULL,
  detail      JSONB NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_audit_logs_idx ON ai.audit_logs (business_id, created_at DESC);

-- Row-level security. The service logs in as a role that may bypass RLS, so every AI query
-- runs after SET LOCAL ROLE peek_ai_app (see db/index.js), which cannot.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'peek_ai_app') THEN
    CREATE ROLE peek_ai_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  EXECUTE format('GRANT peek_ai_app TO %I', current_user);
END $$;

GRANT USAGE ON SCHEMA ai TO peek_ai_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  ai.conversations, ai.messages, ai.tool_executions, ai.usage_logs, ai.feedback, ai.recommendations,
  ai.provider_settings, ai.explanations, ai.product_pairs, ai.pair_runs, ai.suggestion_results
  TO peek_ai_app;
GRANT SELECT, INSERT, UPDATE ON ai.actions TO peek_ai_app;
GRANT INSERT ON ai.audit_logs TO peek_ai_app;

DO $$
DECLARE
  t TEXT;
  tenant CONSTANT TEXT := $q$business_id = NULLIF(current_setting('app.business_id', true), '')::uuid$q$;
  own CONSTANT TEXT := $q$user_id = NULLIF(current_setting('app.user_id', true), '')::uuid$q$;
BEGIN
  FOREACH t IN ARRAY ARRAY['conversations', 'messages', 'tool_executions', 'usage_logs', 'feedback',
                           'recommendations', 'actions', 'provider_settings', 'audit_logs', 'explanations',
                           'product_pairs', 'pair_runs', 'suggestion_results']
  LOOP
    EXECUTE format('ALTER TABLE ai.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON ai.%I', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON ai.%I USING (%s) WITH CHECK (%s)', t, tenant, tenant);
  END LOOP;

  -- Conversations are private to the person who had them.
  EXECUTE 'DROP POLICY IF EXISTS own_rows ON ai.conversations';
  EXECUTE format('CREATE POLICY own_rows ON ai.conversations AS RESTRICTIVE USING (%s) WITH CHECK (%s)', own, own);
  EXECUTE 'DROP POLICY IF EXISTS own_rows ON ai.messages';
  EXECUTE 'CREATE POLICY own_rows ON ai.messages AS RESTRICTIVE
           USING (EXISTS (SELECT 1 FROM ai.conversations c WHERE c.id = conversation_id))';
END $$;
