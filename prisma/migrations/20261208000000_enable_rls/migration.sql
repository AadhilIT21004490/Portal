-- Supabase exposes the public schema through its Data API (PostgREST) to anyone
-- holding the publishable key. This app never uses that API: it connects as the
-- table owner, which bypasses RLS. Turning RLS on with no policies closes the
-- API off completely (NFR-1.3). Every later migration that creates a table must
-- end with: ALTER TABLE "<name>" ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
