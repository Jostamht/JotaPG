-- Mesas de la fiesta: cada boda puede tener sus mesas (con cuántos lugares tienen) y cada invitado puede tener una mesa.
-- capacity vacío = la mesa no tiene límite puesto.
CREATE TABLE IF NOT EXISTS seating_tables (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  invite_id  TEXT NOT NULL REFERENCES couples(invite_id),
  name       TEXT NOT NULL,
  capacity   INTEGER CHECK (capacity IS NULL OR capacity BETWEEN 1 AND 100),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (invite_id, name)
);

CREATE INDEX IF NOT EXISTS idx_seating_invite ON seating_tables(invite_id);

ALTER TABLE guests ADD COLUMN table_id INTEGER REFERENCES seating_tables(id) ON DELETE SET NULL;
