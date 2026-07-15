-- Ensure trigger to auto-create profile + role exists
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Create the admin user directly (email confirmed) if not present
DO $$
DECLARE
  new_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'moanwar166@icloud.com') THEN
    new_id := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, email_change,
      email_change_token_new, recovery_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      new_id, 'authenticated', 'authenticated',
      'moanwar166@icloud.com',
      crypt('Mohamedanwar166@@', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"display_name":"Admin"}'::jsonb,
      now(), now(), '', '', '', ''
    );
    INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    VALUES (gen_random_uuid(), new_id,
      jsonb_build_object('sub', new_id::text, 'email', 'moanwar166@icloud.com', 'email_verified', true),
      'email', new_id::text, now(), now(), now());
    INSERT INTO public.profiles (id, display_name) VALUES (new_id, 'Admin') ON CONFLICT DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (new_id, 'admin') ON CONFLICT DO NOTHING;
  ELSE
    -- ensure password + confirmation are correct
    UPDATE auth.users
      SET encrypted_password = crypt('Mohamedanwar166@@', gen_salt('bf')),
          email_confirmed_at = COALESCE(email_confirmed_at, now()),
          updated_at = now()
      WHERE email = 'moanwar166@icloud.com';
    INSERT INTO public.user_roles (user_id, role)
      SELECT id, 'admin' FROM auth.users WHERE email = 'moanwar166@icloud.com'
      ON CONFLICT DO NOTHING;
  END IF;
END $$;