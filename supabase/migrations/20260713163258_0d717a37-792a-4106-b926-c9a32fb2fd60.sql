
ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS adsense_position_home text NOT NULL DEFAULT 'middle',
  ADD COLUMN IF NOT EXISTS adsense_position_channel text NOT NULL DEFAULT 'bottom',
  ADD COLUMN IF NOT EXISTS adsense_show_home boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS adsense_show_channel boolean NOT NULL DEFAULT true;

DROP FUNCTION IF EXISTS public.get_public_ad_settings();

CREATE OR REPLACE FUNCTION public.get_public_ad_settings()
 RETURNS TABLE(
   adsense_client text,
   adsense_slot_home text,
   adsense_slot_channel text,
   adsense_enabled boolean,
   adsense_position_home text,
   adsense_position_channel text,
   adsense_show_home boolean,
   adsense_show_channel boolean
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT adsense_client, adsense_slot_home, adsense_slot_channel, adsense_enabled,
         adsense_position_home, adsense_position_channel,
         adsense_show_home, adsense_show_channel
  FROM public.admin_settings WHERE id = 1
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email,'@',1)));
  IF NEW.email = 'moanwar166@icloud.com' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin')
    ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user')
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;

DO $$
DECLARE
  admin_uid uuid;
BEGIN
  SELECT id INTO admin_uid FROM auth.users WHERE email = 'moanwar166@icloud.com' LIMIT 1;
  IF admin_uid IS NULL THEN
    admin_uid := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data, is_super_admin
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      admin_uid, 'authenticated', 'authenticated',
      'moanwar166@icloud.com',
      crypt('Mohamedanwar166@@', gen_salt('bf')),
      now(), now(), now(),
      jsonb_build_object('provider','email','providers',ARRAY['email']),
      jsonb_build_object('display_name','Admin'),
      false
    );
    INSERT INTO auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    VALUES (
      gen_random_uuid(), admin_uid, admin_uid::text,
      jsonb_build_object('sub', admin_uid::text, 'email', 'moanwar166@icloud.com', 'email_verified', true),
      'email', now(), now(), now()
    );
  END IF;

  INSERT INTO public.profiles (id, display_name)
  VALUES (admin_uid, 'Admin')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role) VALUES (admin_uid, 'admin')
  ON CONFLICT (user_id, role) DO NOTHING;
END $$;
