// ------------------------------------------------------------
// Mesas de la fiesta (migración 009; su lugar en el plano, 011; escenario y novios, 012; mesa de los novios con lugares, 017): reglas para crear, buscar y listar las mesas de una boda.
// Solo las ve la pareja (y el administrador) en su panel; la invitación nunca las recibe.
// ------------------------------------------------------------

import { normalize } from "./invite-api.js";

export const MAX_TABLES_PER_WEDDING = 100;
export const MAX_TABLE_NAME = 40;
export const MAX_CAPACITY = 100;

// Nombre de mesa limpio (espacios de más fuera), o null si no sirve.
export function cleanTableName(value) {
  const name = String(value ?? "").trim().replace(/\s+/g, " ");
  if (!name || name.length > MAX_TABLE_NAME) return null;
  return name;
}

// Lugares de la mesa: vacío = sin límite (null); si no, un entero de 1 a 100.
// Devuelve { value } o { error: "invalid_capacity" }.
export function parseCapacity(value) {
  if (value === undefined || value === null || String(value).trim() === "") return { value: null };
  const n = Number(String(value).trim());
  if (!Number.isInteger(n) || n < 1 || n > MAX_CAPACITY) return { error: "invalid_capacity" };
  return { value: n };
}

// Las mesas de la boda en orden natural («Mesa 2» antes que «Mesa 10»), con su lugar en el plano (pos_x, pos_y; null = sin ubicar)
// y head (true = la mesa de los novios, migración 017; va primero). Devuelve null si la migración 009 todavía no se corrió
// (así el resto del sitio sigue funcionando). Sin la 011 las mesas vienen sin pos_x ni pos_y (el panel esconde el plano);
// sin la 017 ninguna es la de los novios.
export async function listTables(env, inviteId) {
  let results = null;
  for (const columnas of ["id, name, capacity, pos_x, pos_y, is_head", "id, name, capacity, pos_x, pos_y", "id, name, capacity"]) {
    try {
      ({ results } = await env.DB
        .prepare(`SELECT ${columnas} FROM seating_tables WHERE invite_id = ?`)
        .bind(inviteId)
        .all());
      break;
    } catch {}
  }
  if (results === null) return null;
  return results
    .map(({ is_head, ...t }) => ({ ...t, head: is_head === 1 }))
    .sort((a, b) => b.head - a.head || a.name.localeCompare(b.name, "es", { numeric: true, sensitivity: "base" }));
}

// Mesa de los novios (migración 017): siempre tiene los 2 lugares de la pareja, que cuentan en capacity
// (capacity = 2 + los lugares para familia o amigos). No tiene «sin límite». Se llama así y no se le cambia el nombre.
export const HEAD_TABLE_NAME = "Mesa de los novios";
export const HEAD_SEATS = 2;
export const MAX_HEAD_EXTRA = 20;

// ¿Ya se corrió la migración 017 (mesa de los novios)?
export async function headReady(env) {
  try {
    await env.DB.prepare("SELECT is_head FROM seating_tables LIMIT 1").all();
    return true;
  } catch {
    return false;
  }
}

// Lugares extra de la mesa de los novios (además de la pareja): entero de 0 a 20. Devuelve { value } (capacity total) o { error }.
export function parseHeadExtra(value) {
  const n = Number(String(value ?? "").trim());
  if (String(value ?? "").trim() === "" || !Number.isInteger(n) || n < 0 || n > MAX_HEAD_EXTRA) return { error: "invalid_head_seats" };
  return { value: HEAD_SEATS + n };
}

// ¿Ya se corrió la migración 011 (plano del salón)?
export async function layoutReady(env) {
  try {
    await env.DB.prepare("SELECT pos_x, pos_y FROM seating_tables LIMIT 1").all();
    return true;
  } catch {
    return false;
  }
}

// Una posición del plano: un número de 0 a 100 (se guarda con un decimal), o null si no sirve.
export function cleanPosition(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) return null;
  return Math.round(value * 10) / 10;
}

// Lo que se guarda aparte del lugar de las mesas (migración 012), como texto en couples.plan_extras:
//   { stage: {x, y}, head: {x, y}, door: {x, y}, dance: {x, y}, scale: { tables, stage, head, dance }, turn: { stage, head, dance },
//     tables: { "<id de mesa>": { scale, turn, shape } } }
// stage = escenario de la música y la banda, head = mesa de los novios, door = la entrada del salón, dance = pista de baile (x e y en %),
// scale = cuánto se agrandó o achicó cada cosa (1 = tamaño normal; scale.tables es el tamaño de las mesas que no tienen uno propio),
// turn = cuánto está girado el escenario y la mesa de los novios (0, 45, 90 o 135 grados),
// tables = lo propio de cada mesa: su tamaño, su giro y su forma ("round" = redonda, "long" = larga); todo opcional.
// door, dance, scale, turn y tables son opcionales (también dance dentro de scale y turn) (un guardado anterior no los traía).
// cleanExtras revisa lo que llega: si algo no sirve, devuelve null y no se guarda nada.
// parseExtras lee lo guardado (null si no hay o está mal).
export const MIN_SCALE = 0.5;
export const MAX_SCALE = 2.5;
export const TURNS = [0, 45, 90, 135];
export const SHAPES = ["round", "long"];

export function cleanScale(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < MIN_SCALE || value > MAX_SCALE) return null;
  return Math.round(value * 100) / 100;
}

export function cleanExtras(value) {
  if (!value || typeof value !== "object") return null;
  const out = {};
  for (const key of ["stage", "head"]) {
    const x = cleanPosition(value[key]?.x);
    const y = cleanPosition(value[key]?.y);
    if (x === null || y === null) return null;
    out[key] = { x, y };
  }
  if (value.dance !== undefined) {
    const x = cleanPosition(value.dance?.x);
    const y = cleanPosition(value.dance?.y);
    if (x === null || y === null) return null;
    out.dance = { x, y };
  }
  if (value.door !== undefined) {
    const x = cleanPosition(value.door?.x);
    const y = cleanPosition(value.door?.y);
    if (x === null || y === null) return null;
    out.door = { x, y };
  }
  if (value.scale !== undefined) {
    const scale = {};
    for (const key of ["tables", "stage", "head"]) {
      const n = cleanScale(value.scale?.[key]);
      if (n === null) return null;
      scale[key] = n;
    }
    if (value.scale.dance !== undefined) {
      scale.dance = cleanScale(value.scale.dance);
      if (scale.dance === null) return null;
    }
    out.scale = scale;
  }
  if (value.turn !== undefined) {
    const turn = {};
    for (const key of ["stage", "head"]) {
      const n = value.turn?.[key];
      if (!TURNS.includes(n)) return null;
      turn[key] = n;
    }
    if (value.turn.dance !== undefined) {
      if (!TURNS.includes(value.turn.dance)) return null;
      turn.dance = value.turn.dance;
    }
    out.turn = turn;
  }
  if (value.tables !== undefined) {
    if (!value.tables || typeof value.tables !== "object" || Array.isArray(value.tables)) return null;
    const entries = Object.entries(value.tables);
    if (entries.length > MAX_TABLES_PER_WEDDING) return null;
    const tables = {};
    for (const [id, t] of entries) {
      if (!/^[1-9][0-9]{0,9}$/.test(id) || !t || typeof t !== "object") return null;
      const clean = {};
      if (t.scale !== undefined) {
        clean.scale = cleanScale(t.scale);
        if (clean.scale === null) return null;
      }
      if (t.turn !== undefined) {
        if (!TURNS.includes(t.turn)) return null;
        clean.turn = t.turn;
      }
      if (t.shape !== undefined) {
        if (!SHAPES.includes(t.shape)) return null;
        clean.shape = t.shape;
      }
      tables[id] = clean;
    }
    out.tables = tables;
  }
  return out;
}

export function parseExtras(text) {
  if (!text) return null;
  try {
    return cleanExtras(JSON.parse(text));
  } catch {
    return null;
  }
}

// La mesa con ese nombre (sin importar tildes ni mayúsculas), o null.
export function findTable(tables, name, ignoreId = null) {
  const key = normalize(name);
  // ignoreId es la mesa que se está editando (no cuenta contra sí misma). Las que se crean en el mismo
  // envío todavía no tienen id (null) y sí cuentan, por eso solo se descarta si hay un ignoreId de verdad.
  return (
    tables.find((t) => !(ignoreId !== null && t.id === ignoreId) && normalize(t.name) === key) || null
  );
}
