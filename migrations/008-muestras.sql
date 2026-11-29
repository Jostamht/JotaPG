-- Separa las muestras de las bodas reales en /admin.
-- kind: 'real' (boda de verdad, el valor de fábrica) o 'sample' (invitación de muestra).
ALTER TABLE couples ADD COLUMN kind TEXT NOT NULL DEFAULT 'real' CHECK (kind IN ('real', 'sample'));

-- Las que ya existen y se llaman "muestra…" pasan a ser muestras.
UPDATE couples SET kind = 'sample' WHERE invite_id LIKE 'muestra%';
