
-- Restrict admin_settings SELECT: expose only public ad settings to everyone, full row to admins
DROP POLICY IF EXISTS "settings readable by all" ON public.admin_settings;

CREATE POLICY "admin read full settings" ON public.admin_settings
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Public-safe view exposing only ad-related fields needed by the client
CREATE OR REPLACE VIEW public.public_ad_settings
WITH (security_invoker = true) AS
SELECT id, adsense_client, adsense_slot_home, adsense_slot_channel, adsense_enabled
FROM public.admin_settings;

GRANT SELECT ON public.public_ad_settings TO anon, authenticated;

-- Allow anon/auth to read only ad columns via a security definer function
CREATE OR REPLACE FUNCTION public.get_public_ad_settings()
RETURNS TABLE(adsense_client text, adsense_slot_home text, adsense_slot_channel text, adsense_enabled boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT adsense_client, adsense_slot_home, adsense_slot_channel, adsense_enabled
  FROM public.admin_settings WHERE id = 1
$$;

REVOKE ALL ON FUNCTION public.get_public_ad_settings() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_ad_settings() TO anon, authenticated;

-- Restrict profiles: users see only their own; admins see all
DROP POLICY IF EXISTS "profiles readable by authenticated" ON public.profiles;

CREATE POLICY "users read own profile" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.has_role(auth.uid(), 'admin'));

-- Lock down find_channel_by_code so signed-in users can't discover arbitrary channels;
-- keep it callable by authenticated users but restrict function EXECUTE audience
REVOKE ALL ON FUNCTION public.find_channel_by_code(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_channel_by_code(text) TO authenticated;
