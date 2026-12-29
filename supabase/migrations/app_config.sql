-- ============================================================
-- ENERGEIA: App Config Table
-- Stores remote flags read on app launch.
-- Current keys:
--   min_ios_version  TEXT  e.g. "1.2.0"
--     Set this to the oldest version you still support.
--     Any installed version below this will be shown a
--     non-dismissable "Update Required" modal on launch.
--     Default "0.0.0" means the gate is OFF — no one is blocked.
-- ============================================================

CREATE TABLE IF NOT EXISTS app_config (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Gate is off by default — no one blocked until you raise this
INSERT INTO app_config (key, value)
VALUES ('min_ios_version', '0.0.0')
ON CONFLICT (key) DO NOTHING;

-- The app reads this before sign-in, and only the dashboard writes it.
ALTER TABLE app_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read the app config" ON app_config;
CREATE POLICY "Anyone can read the app config" ON app_config
  FOR SELECT TO anon, authenticated USING (true);
REVOKE ALL ON app_config FROM anon, authenticated;
GRANT SELECT ON app_config TO anon, authenticated;
