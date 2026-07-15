
-- Roles
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles readable by authenticated" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "users insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE POLICY "users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_role(auth.uid(),'admin'));

-- Auto-create profile + first-user-is-admin
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE user_count INT;
BEGIN
  INSERT INTO public.profiles (id, display_name) VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email,'@',1)));
  SELECT COUNT(*) INTO user_count FROM auth.users;
  IF user_count = 1 THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin');
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user');
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Admin settings (singleton)
CREATE TABLE public.admin_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  adsense_client TEXT DEFAULT '',
  adsense_slot_home TEXT DEFAULT '',
  adsense_slot_channel TEXT DEFAULT '',
  adsense_enabled BOOLEAN NOT NULL DEFAULT false,
  channels_enabled BOOLEAN NOT NULL DEFAULT true,
  max_file_mb INT NOT NULL DEFAULT 2048,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.admin_settings TO anon, authenticated;
GRANT ALL ON public.admin_settings TO service_role;
ALTER TABLE public.admin_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "settings readable by all" ON public.admin_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "admin update settings" ON public.admin_settings FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin insert settings" ON public.admin_settings FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
INSERT INTO public.admin_settings (id) VALUES (1);

-- Channels
CREATE TABLE public.channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  host_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  receiver_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'waiting', -- waiting | connected | ended
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);
GRANT SELECT, INSERT, UPDATE ON public.channels TO authenticated;
GRANT ALL ON public.channels TO service_role;
ALTER TABLE public.channels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "channels: participants read" ON public.channels FOR SELECT TO authenticated USING (
  auth.uid() = host_id OR auth.uid() = receiver_id OR public.has_role(auth.uid(),'admin')
);
CREATE POLICY "channels: any authenticated read by code" ON public.channels FOR SELECT TO authenticated USING (true);
CREATE POLICY "channels: host insert" ON public.channels FOR INSERT TO authenticated WITH CHECK (auth.uid() = host_id);
CREATE POLICY "channels: participants update" ON public.channels FOR UPDATE TO authenticated USING (
  auth.uid() = host_id OR auth.uid() = receiver_id OR public.has_role(auth.uid(),'admin')
) WITH CHECK (true);

-- File transfer logs (metadata only, no content storage)
CREATE TABLE public.file_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  receiver_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  filename TEXT NOT NULL,
  size BIGINT NOT NULL,
  mime TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | completed | failed
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);
GRANT SELECT, INSERT, UPDATE ON public.file_transfers TO authenticated;
GRANT ALL ON public.file_transfers TO service_role;
ALTER TABLE public.file_transfers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "transfers: participants read" ON public.file_transfers FOR SELECT TO authenticated USING (
  auth.uid() = sender_id OR auth.uid() = receiver_id OR public.has_role(auth.uid(),'admin')
);
CREATE POLICY "transfers: sender insert" ON public.file_transfers FOR INSERT TO authenticated WITH CHECK (auth.uid() = sender_id);
CREATE POLICY "transfers: participants update" ON public.file_transfers FOR UPDATE TO authenticated USING (
  auth.uid() = sender_id OR auth.uid() = receiver_id OR public.has_role(auth.uid(),'admin')
) WITH CHECK (true);
