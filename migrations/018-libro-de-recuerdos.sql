-- ============================================================
-- Migración 018: el libro de recuerdos.
--   memories = los mensajes que los invitados dejan para la pareja (solo los ve la pareja en su panel).
--     source: 'link' = lo escribió un invitado desde su link personal (guest_id dice quién),
--             'qr'   = lo escribió cualquiera desde el QR del salón (author es el nombre que escribió).
--     hidden: 1 = la pareja lo escondió (no sale en el libro ni en el PDF; se puede volver a mostrar).
--     sender: una huella de la conexión (no la dirección) para poner un límite de mensajes por conexión.
--   couples.book_extra = 1 cuando una boda Clásico pagó el extra «Libro de recuerdos» (Boutique y A medida ya lo traen).
-- Se corre una sola vez. Si todavía no la corriste, todo funciona igual que antes (el libro no aparece).
-- ============================================================

CREATE TABLE IF NOT EXISTS memories (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  invite_id  TEXT NOT NULL,
  guest_id   INTEGER,
  author     TEXT NOT NULL,
  message    TEXT NOT NULL,
  source     TEXT NOT NULL CHECK (source IN ('link', 'qr')),
  hidden     INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
  sender     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_memories_invite ON memories(invite_id);

ALTER TABLE couples ADD COLUMN book_extra INTEGER NOT NULL DEFAULT 0 CHECK (book_extra IN (0, 1));

-- Verificación (solo lectura): tiene que dar 1 y 1.
-- SELECT (SELECT COUNT(*) FROM sqlite_master WHERE name = 'memories') AS libro, (SELECT COUNT(*) FROM pragma_table_info('couples') WHERE name = 'book_extra') AS extra;
