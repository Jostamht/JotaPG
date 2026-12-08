-- ============================================================
-- Migración 017: la mesa de los novios con lugares.
--   is_head = 1 marca la mesa de los novios de cada boda (una por boda; la crea la pareja desde Mesas).
--   Sus 2 primeros lugares son de la pareja y cuentan en capacity; el resto es para familia o amigos.
-- Se corre una sola vez. Si todavía no la corriste, todo funciona igual que antes
-- (la mesa de los novios del plano es solo un dibujo, sin lugares).
-- ============================================================

ALTER TABLE seating_tables ADD COLUMN is_head INTEGER NOT NULL DEFAULT 0 CHECK (is_head IN (0, 1));

-- Verificación (solo lectura): las mesas de los novios que ya se crearon (al principio, ninguna).
-- SELECT invite_id, name, capacity, is_head FROM seating_tables WHERE is_head = 1;
