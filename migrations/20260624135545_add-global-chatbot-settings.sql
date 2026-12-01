CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  chatbot_active boolean NOT NULL DEFAULT true,
  updated_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (key, chatbot_active)
VALUES ('global', true)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_read_app_settings"
  ON public.app_settings
  FOR SELECT
  TO authenticated
  USING (true);
