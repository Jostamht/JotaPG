-- ============================================================
-- Base de datos de JotaPG (Cloudflare D1)
-- Tres listas principales: "couples" (las parejas), "guests" (los invitados de cada pareja)
-- y "rsvps" (las respuestas), más dos para el anti-spam: "rsvp_attempts" y "login_attempts".
-- Los secretos (SESSION_SECRET, ADMIN_CODE, TURNSTILE_SECRET) NO viven aquí: están solo en Cloudflare.
-- ============================================================

-- Lista 1: las parejas
CREATE TABLE IF NOT EXISTS couples (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  invite_id      TEXT NOT NULL UNIQUE,   -- nombre corto de la invitación, ej. "juancarlos"
  names          TEXT NOT NULL,          -- ej. "Juan y Carla"
  allowed_origin TEXT NOT NULL,          -- dirección de su invitación, ej. "https://juancarlos.pages.dev"
  access_code    TEXT NOT NULL UNIQUE,   -- el código con el que entran a su panel
  wedding_date   TEXT,                   -- fecha y hora de la boda, ej. "2026-12-12T16:00" (opcional)
  rsvp_mode      TEXT NOT NULL DEFAULT 'typed' CHECK (rsvp_mode IN ('typed', 'link', 'both')),
                                         -- todas confirman con link personal; 'typed' ya no se usa y 'both' solo sirve a una muestra con la plantilla vieja
  package        TEXT NOT NULL DEFAULT 'boutique' CHECK (package IN ('clasico', 'boutique', 'a_medida')),
                                         -- paquete: clasico = panel simple (lista, links y quién confirmó), boutique y a_medida = panel completo
  kind           TEXT NOT NULL DEFAULT 'real' CHECK (kind IN ('real', 'sample')),
                                         -- real = boda de verdad, sample = invitación de muestra (solo cambia en qué lista de /admin aparece)
  book_extra     INTEGER NOT NULL DEFAULT 0 CHECK (book_extra IN (0, 1)),
                                         -- 1 = una boda Clásico que pagó el extra «Libro de recuerdos» (Boutique y A medida ya lo traen)
  plan_extras    TEXT,                   -- plano del salón: posición del escenario, de la mesa de los novios, de la pista de baile y de la entrada (en %), el tamaño y giro de cada cosa y la forma de cada mesa (texto JSON; vacío = en su lugar de fábrica)
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Mesas de la fiesta de cada pareja (solo las ven la pareja y el administrador; capacity vacío = sin límite)
CREATE TABLE IF NOT EXISTS seating_tables (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  invite_id  TEXT NOT NULL REFERENCES couples(invite_id),
  name       TEXT NOT NULL,
  capacity   INTEGER CHECK (capacity IS NULL OR capacity BETWEEN 1 AND 100),
  pos_x      REAL,                 -- su lugar en el plano del salón: % del ancho (vacío = sin ubicar)
  pos_y      REAL,                 -- y % del alto
  is_head    INTEGER NOT NULL DEFAULT 0 CHECK (is_head IN (0, 1)),  -- 1 = la mesa de los novios (sus 2 lugares cuentan en capacity)
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (invite_id, name)
);

CREATE INDEX IF NOT EXISTS idx_seating_invite ON seating_tables(invite_id);

-- Familias de cada pareja (solo para organizarse: cada invitado sigue con sus pases, su celular y su respuesta)
CREATE TABLE IF NOT EXISTS families (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  invite_id  TEXT NOT NULL REFERENCES couples(invite_id),
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (invite_id, name)
);

CREATE INDEX IF NOT EXISTS idx_families_invite ON families(invite_id);

-- Lista 2: los invitados de cada pareja (la lista que se cargó para la boda)
CREATE TABLE IF NOT EXISTS guests (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  invite_id   TEXT NOT NULL REFERENCES couples(invite_id),  -- a qué pareja pertenece
  name        TEXT NOT NULL,                                -- como aparece en su invitación
  passes      INTEGER NOT NULL DEFAULT 1 CHECK (passes BETWEEN 1 AND 10),  -- pases disponibles
  phone       TEXT NOT NULL CHECK (length(phone) BETWEEN 4 AND 20),        -- celular completo, solo dígitos
  guest_code  TEXT,                                             -- código privado para su link personal (16 letras/números al azar)
  table_id    INTEGER REFERENCES seating_tables(id) ON DELETE SET NULL,  -- su mesa (opcional)
  family_id   INTEGER REFERENCES families(id) ON DELETE SET NULL,        -- su familia (opcional)
  household   TEXT CHECK (household IN ('family', 'couple', 'single')),  -- tipo: familia, pareja o soltero (opcional)
  children    INTEGER NOT NULL DEFAULT 0 CHECK (children >= 0),          -- de sus pases, cuántos son niños (opcional)
  infants     INTEGER NOT NULL DEFAULT 0 CHECK (infants >= 0),           -- de sus pases, cuántos son bebés (opcional)
  invite_sent_at   TEXT,                                         -- cuándo se le mandó la invitación por WhatsApp desde el panel (vacío = no)
  reminder_sent_at TEXT,                                         -- cuándo se le mandó el recordatorio (vacío = no)
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (invite_id, name)
);

CREATE INDEX IF NOT EXISTS idx_guests_invite ON guests(invite_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_guests_code ON guests(guest_code);

-- Lista 3: las respuestas de los invitados
CREATE TABLE IF NOT EXISTS rsvps (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  invite_id    TEXT NOT NULL REFERENCES couples(invite_id),  -- a qué pareja pertenece
  guest_id     INTEGER REFERENCES guests(id),                -- qué invitado respondió
  guest_name   TEXT NOT NULL,
  attending    INTEGER NOT NULL CHECK (attending IN (0, 1)), -- 1 = viene, 0 = no viene
  guests_count INTEGER NOT NULL DEFAULT 1 CHECK (guests_count BETWEEN 0 AND 10),
  dietary      TEXT,                     -- restricciones de comida
  message      TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rsvps_invite ON rsvps(invite_id);
CREATE INDEX IF NOT EXISTS idx_rsvps_guest ON rsvps(guest_id);

-- Libro de recuerdos: los mensajes que los invitados dejan para la pareja (solo los ve la pareja)
-- source: 'link' = desde su link personal (guest_id), 'qr' = desde el QR del salón (author = el nombre que escribió).
-- hidden = 1: la pareja lo escondió. sender: huella de la conexión (no la dirección), para el límite de mensajes.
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

-- Bloqueo por celulares equivocados (anti-spam): ver lib/attempts.js
CREATE TABLE IF NOT EXISTS rsvp_attempts (
  invite_id    TEXT NOT NULL,
  guest_id     INTEGER NOT NULL,
  fails        INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  PRIMARY KEY (invite_id, guest_id)
);

-- Límite de intentos al entrar (/login): ver lib/login-attempts.js
CREATE TABLE IF NOT EXISTS login_attempts (
  key          TEXT PRIMARY KEY,
  fails        INTEGER NOT NULL DEFAULT 0,
  last_fail    INTEGER NOT NULL,
  locked_until INTEGER
);
