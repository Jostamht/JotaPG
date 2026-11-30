-- Familias: cada boda puede agrupar a sus invitados en familias (solo para organizarse; cada invitado
-- sigue teniendo sus propios pases, su celular y su respuesta).
CREATE TABLE IF NOT EXISTS families (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  invite_id  TEXT NOT NULL REFERENCES couples(invite_id),
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (invite_id, name)
);

CREATE INDEX IF NOT EXISTS idx_families_invite ON families(invite_id);

ALTER TABLE guests ADD COLUMN family_id INTEGER REFERENCES families(id) ON DELETE SET NULL;
