
ALTER TABLE public.channels ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 minutes');
ALTER TABLE public.channels ALTER COLUMN expires_at SET DEFAULT (now() + interval '30 minutes');

ALTER TABLE public.file_transfers ADD COLUMN IF NOT EXISTS checksum TEXT;
ALTER TABLE public.file_transfers ADD COLUMN IF NOT EXISTS checksum_ok BOOLEAN;

DROP FUNCTION IF EXISTS public.find_channel_by_code(text);
CREATE OR REPLACE FUNCTION public.find_channel_by_code(_code text)
RETURNS TABLE(id uuid, code text, host_id uuid, receiver_id uuid, status text, expires_at timestamptz)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT id, code, host_id, receiver_id, status, expires_at
  FROM public.channels
  WHERE code = _code
    AND status <> 'ended'
    AND expires_at > now()
  LIMIT 1
$$;
