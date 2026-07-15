CREATE TABLE IF NOT EXISTS public.event_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  status text,
  code text,
  channel_id uuid,
  actor text,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.event_logs TO anon, authenticated;
GRANT ALL ON public.event_logs TO service_role;
ALTER TABLE public.event_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "logs anon+auth insert" ON public.event_logs;
CREATE POLICY "logs anon+auth insert" ON public.event_logs FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "logs admin read" ON public.event_logs;
CREATE POLICY "logs admin read" ON public.event_logs FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE INDEX IF NOT EXISTS event_logs_created_idx ON public.event_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS event_logs_type_idx ON public.event_logs (event_type);