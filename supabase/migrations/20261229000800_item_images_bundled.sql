-- ============================================================
-- ITEM IMAGES: use the bundled (transparent) art for nine items
-- APPLIED to the live database on 2026-12-29 (by hand in the SQL editor).
--
-- These rows pointed at old copies in Supabase storage that still had a white
-- background baked in. The app already bundles transparent versions under the
-- same keys (utils/resolveItemImage.ts), so the rows now carry the bare key.
-- Idempotent: once a row holds a bare key it no longer matches 'http%'.
-- ============================================================

UPDATE items_master
SET image_path = regexp_replace(image_path, '^.*/([^/]*)[.](png|jpg)$', '\1')
WHERE image_path LIKE 'http%'
  AND regexp_replace(image_path, '^.*/([^/]*)[.](png|jpg)$', '\1') IN (
    'candle', 'chotki', 'great-schema-robes', 'philokalia', 'prosphora-bread',
    'relic-skull', 'shield', 'sword', 'warrior-helmet'
  );
