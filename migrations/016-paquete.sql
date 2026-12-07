-- ============================================================
-- Migración 016: el paquete de cada boda (decide qué ve la pareja en su panel).
--   clasico  = panel simple: su lista, el link de cada invitado y quién confirmó
--   boutique = panel completo (el valor de las bodas que ya existen)
--   a_medida = panel completo
-- Se corre una sola vez. Si todavía no la corriste, todo funciona igual que antes
-- (todas las bodas tienen el panel completo); solo que no se puede elegir el paquete.
-- ============================================================

ALTER TABLE couples ADD COLUMN package TEXT NOT NULL DEFAULT 'boutique' CHECK (package IN ('clasico', 'boutique', 'a_medida'));

-- Verificación (solo lectura): cada boda con su paquete.
-- SELECT invite_id, names, package FROM couples;
