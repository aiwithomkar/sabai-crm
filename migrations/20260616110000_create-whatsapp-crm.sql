CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  role text NOT NULL CHECK (role IN ('owner', 'admin', 'agent', 'viewer')),
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wa_id text NOT NULL UNIQUE,
  phone_e164 text NOT NULL,
  display_name text NOT NULL,
  profile_name text,
  email text,
  city text,
  source text NOT NULL DEFAULT 'unknown',
  lead_stage text NOT NULL DEFAULT 'new' CHECK (lead_stage IN ('new', 'qualified', 'interested', 'booked', 'won', 'lost')),
  lead_score integer NOT NULL DEFAULT 0 CHECK (lead_score >= 0 AND lead_score <= 100),
  opted_in_marketing boolean NOT NULL DEFAULT false,
  opted_in_utility boolean NOT NULL DEFAULT false,
  opted_out boolean NOT NULL DEFAULT false,
  opt_out_reason text,
  last_user_message_at timestamptz,
  last_business_message_at timestamptz,
  customer_service_window_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  channel text NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'pending', 'resolved', 'spam')),
  assigned_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ai_enabled boolean NOT NULL DEFAULT true,
  ai_mode text NOT NULL DEFAULT 'draft' CHECK (ai_mode IN ('off', 'draft', 'auto')),
  human_takeover boolean NOT NULL DEFAULT false,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
  last_message_at timestamptz NOT NULL DEFAULT now(),
  last_message_preview text NOT NULL DEFAULT '',
  unread_count integer NOT NULL DEFAULT 0 CHECK (unread_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (contact_id, channel)
);

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  channel text NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp')),
  direction text NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  sender_type text NOT NULL CHECK (sender_type IN ('customer', 'ai', 'human', 'system', 'campaign')),
  sender_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  whatsapp_message_id text UNIQUE,
  whatsapp_context_message_id text,
  message_type text NOT NULL DEFAULT 'text',
  body text NOT NULL DEFAULT '',
  media_url text,
  template_name text,
  template_language text,
  template_variables jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'queued',
  error_code text,
  error_message text,
  raw_payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  failed_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.message_status_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  whatsapp_message_id text NOT NULL,
  status text NOT NULL,
  timestamp timestamptz,
  pricing_category text,
  conversation_id_from_meta text,
  raw_payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  language text NOT NULL,
  category text NOT NULL CHECK (category IN ('marketing', 'utility', 'authentication', 'service')),
  status text NOT NULL CHECK (status IN ('approved', 'pending', 'rejected', 'paused')),
  body text NOT NULL,
  variables_schema jsonb NOT NULL DEFAULT '[]'::jsonb,
  meta_template_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (name, language)
);

CREATE TABLE IF NOT EXISTS public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  template_id uuid NOT NULL REFERENCES public.templates(id) ON DELETE RESTRICT,
  segment_definition jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'running', 'paused', 'completed', 'failed')),
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  scheduled_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.campaign_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'queued',
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  UNIQUE (campaign_id, contact_id)
);

CREATE TABLE IF NOT EXISTS public.notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  trigger_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  model text NOT NULL,
  prompt_version text NOT NULL,
  input_summary text NOT NULL DEFAULT '',
  retrieved_context jsonb NOT NULL DEFAULT '{}'::jsonb,
  output_text text NOT NULL DEFAULT '',
  decision text NOT NULL CHECK (decision IN ('sent', 'drafted', 'blocked', 'escalated', 'ignored')),
  blocked_reason text,
  latency_ms integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  actor_type text NOT NULL CHECK (actor_type IN ('user', 'system', 'webhook', 'ai')),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS contacts_phone_e164_idx ON public.contacts(phone_e164);
CREATE INDEX IF NOT EXISTS contacts_opted_out_idx ON public.contacts(opted_out);
CREATE INDEX IF NOT EXISTS conversations_contact_id_idx ON public.conversations(contact_id);
CREATE INDEX IF NOT EXISTS conversations_status_idx ON public.conversations(status);
CREATE INDEX IF NOT EXISTS conversations_assigned_user_id_idx ON public.conversations(assigned_user_id);
CREATE INDEX IF NOT EXISTS conversations_last_message_at_idx ON public.conversations(last_message_at DESC);
CREATE INDEX IF NOT EXISTS messages_conversation_created_at_idx ON public.messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS messages_contact_created_at_idx ON public.messages(contact_id, created_at);
CREATE INDEX IF NOT EXISTS message_status_events_wamid_idx ON public.message_status_events(whatsapp_message_id);
CREATE INDEX IF NOT EXISTS campaign_recipients_campaign_id_idx ON public.campaign_recipients(campaign_id);
CREATE INDEX IF NOT EXISTS campaign_recipients_contact_id_idx ON public.campaign_recipients(contact_id);
CREATE INDEX IF NOT EXISTS audit_logs_entity_idx ON public.audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON public.audit_logs(created_at DESC);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_status_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_read_users" ON public.users FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read_contacts" ON public.contacts FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read_conversations" ON public.conversations FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read_messages" ON public.messages FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read_message_status_events" ON public.message_status_events FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read_templates" ON public.templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read_campaigns" ON public.campaigns FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read_campaign_recipients" ON public.campaign_recipients FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read_notes" ON public.notes FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read_ai_runs" ON public.ai_runs FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read_audit_logs" ON public.audit_logs FOR SELECT TO authenticated USING (true);
