ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS business_name text,
  ADD COLUMN IF NOT EXISTS business_type text,
  ADD COLUMN IF NOT EXISTS pain_point text,
  ADD COLUMN IF NOT EXISTS service_interest text,
  ADD COLUMN IF NOT EXISTS urgency text,
  ADD COLUMN IF NOT EXISTS preferred_contact text,
  ADD COLUMN IF NOT EXISTS preferred_call_slot text,
  ADD COLUMN IF NOT EXISTS conversation_summary text,
  ADD COLUMN IF NOT EXISTS conversation_summary_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS handoff_status text NOT NULL DEFAULT 'not_ready',
  ADD COLUMN IF NOT EXISTS handoff_reason text,
  ADD COLUMN IF NOT EXISTS human_takeover_reason text,
  ADD COLUMN IF NOT EXISTS qualified_at timestamptz,
  ADD COLUMN IF NOT EXISTS lead_origin text NOT NULL DEFAULT 'organic',
  ADD COLUMN IF NOT EXISTS team_notification_reason text,
  ADD COLUMN IF NOT EXISTS last_team_notified_at timestamptz;

ALTER TABLE public.contacts
  DROP CONSTRAINT IF EXISTS contacts_handoff_status_check,
  ADD CONSTRAINT contacts_handoff_status_check
    CHECK (handoff_status IN ('not_ready', 'needs_contact', 'ready', 'notified'));

CREATE INDEX IF NOT EXISTS contacts_lead_stage_idx ON public.contacts(lead_stage);
CREATE INDEX IF NOT EXISTS contacts_handoff_status_idx ON public.contacts(handoff_status);
CREATE INDEX IF NOT EXISTS contacts_lead_origin_idx ON public.contacts(lead_origin);
