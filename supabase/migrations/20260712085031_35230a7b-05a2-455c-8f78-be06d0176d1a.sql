
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "channels: any authenticated read by code" ON public.channels;

-- Allow authenticated users to look up a channel by code (needed to join)
-- but only expose minimal fields via RPC
CREATE OR REPLACE FUNCTION public.find_channel_by_code(_code TEXT)
RETURNS TABLE(id UUID, code TEXT, host_id UUID, receiver_id UUID, status TEXT)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, code, host_id, receiver_id, status FROM public.channels WHERE code = _code LIMIT 1
$$;
REVOKE EXECUTE ON FUNCTION public.find_channel_by_code(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_channel_by_code(TEXT) TO authenticated;

DROP POLICY IF EXISTS "channels: participants update" ON public.channels;
CREATE POLICY "channels: participants update" ON public.channels FOR UPDATE TO authenticated
USING (auth.uid() = host_id OR auth.uid() = receiver_id OR public.has_role(auth.uid(),'admin'))
WITH CHECK (auth.uid() = host_id OR auth.uid() = receiver_id OR public.has_role(auth.uid(),'admin'));

DROP POLICY IF EXISTS "transfers: participants update" ON public.file_transfers;
CREATE POLICY "transfers: participants update" ON public.file_transfers FOR UPDATE TO authenticated
USING (auth.uid() = sender_id OR auth.uid() = receiver_id OR public.has_role(auth.uid(),'admin'))
WITH CHECK (auth.uid() = sender_id OR auth.uid() = receiver_id OR public.has_role(auth.uid(),'admin'));
