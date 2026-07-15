
-- Make owner columns nullable so guests can use the platform
ALTER TABLE public.channels ALTER COLUMN host_id DROP NOT NULL;
ALTER TABLE public.file_transfers ALTER COLUMN sender_id DROP NOT NULL;

-- Add optional host token for guest ownership identification
ALTER TABLE public.channels ADD COLUMN IF NOT EXISTS host_token text;

-- Replace policies with guest-friendly ones
DROP POLICY IF EXISTS "channels: host insert" ON public.channels;
DROP POLICY IF EXISTS "channels: participants read" ON public.channels;
DROP POLICY IF EXISTS "channels: participants update" ON public.channels;

CREATE POLICY "channels anon+auth insert" ON public.channels
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "channels anon+auth read" ON public.channels
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "channels anon+auth update" ON public.channels
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "transfers: sender insert" ON public.file_transfers;
DROP POLICY IF EXISTS "transfers: participants read" ON public.file_transfers;
DROP POLICY IF EXISTS "transfers: participants update" ON public.file_transfers;

CREATE POLICY "transfers anon+auth insert" ON public.file_transfers
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "transfers admin read" ON public.file_transfers
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));

-- Grant anon access
GRANT SELECT, INSERT, UPDATE ON public.channels TO anon;
GRANT INSERT ON public.file_transfers TO anon;

-- Allow anon to look up channel by code
GRANT EXECUTE ON FUNCTION public.find_channel_by_code(text) TO anon;
