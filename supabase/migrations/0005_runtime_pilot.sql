-- Isolated pilot runtime. Never grant table access to the browser.
-- All commands go through authenticated backend and version-checked updates.
CREATE TABLE IF NOT EXISTS public.pf_runtime_state (
 id smallint PRIMARY KEY CHECK (id=1),
 version integer NOT NULL DEFAULT 0 CHECK (version>=0),
 payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload)='object'),
 bootstrap_hash text,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pf_runtime_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pf_runtime_state FROM PUBLIC, anon, authenticated;
GRANT SELECT,INSERT,UPDATE ON public.pf_runtime_state TO service_role;
INSERT INTO public.pf_runtime_state(id) VALUES (1) ON CONFLICT (id) DO NOTHING;
