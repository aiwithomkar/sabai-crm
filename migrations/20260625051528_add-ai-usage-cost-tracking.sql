ALTER TABLE public.ai_runs
  ADD COLUMN IF NOT EXISTS provider_generation_id text,
  ADD COLUMN IF NOT EXISTS prompt_tokens integer NOT NULL DEFAULT 0 CHECK (prompt_tokens >= 0),
  ADD COLUMN IF NOT EXISTS completion_tokens integer NOT NULL DEFAULT 0 CHECK (completion_tokens >= 0),
  ADD COLUMN IF NOT EXISTS total_tokens integer NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  ADD COLUMN IF NOT EXISTS reasoning_tokens integer NOT NULL DEFAULT 0 CHECK (reasoning_tokens >= 0),
  ADD COLUMN IF NOT EXISTS cached_tokens integer NOT NULL DEFAULT 0 CHECK (cached_tokens >= 0),
  ADD COLUMN IF NOT EXISTS cache_write_tokens integer NOT NULL DEFAULT 0 CHECK (cache_write_tokens >= 0),
  ADD COLUMN IF NOT EXISTS ai_cost_credits numeric(18, 10) NOT NULL DEFAULT 0 CHECK (ai_cost_credits >= 0),
  ADD COLUMN IF NOT EXISTS ai_cost_usd numeric(18, 10) NOT NULL DEFAULT 0 CHECK (ai_cost_usd >= 0),
  ADD COLUMN IF NOT EXISTS usage_source text NOT NULL DEFAULT 'none' CHECK (usage_source IN ('openrouter_usage', 'price_estimate', 'fallback', 'none')),
  ADD COLUMN IF NOT EXISTS usage_metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS ai_runs_conversation_created_at_idx
  ON public.ai_runs(conversation_id, created_at DESC);
