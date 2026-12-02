// ------------------------------------------------------------
// Mesas de la fiesta (migración 009; su lugar en el plano, 011; escenario y novios, 012): reglas para crear, buscar y listar las mesas de una boda.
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

// Las mesas de la boda en orden natural («Mesa 2» antes que «Mesa 10»), con su lugar en el plano (pos_x, pos_y; null = sin ubicar).
// Devuelve null si la migración 009 todavía no se corrió (así el resto del sitio sigue funcionando).
// Sin la migración 011 las mesas vienen sin pos_x ni pos_y (el panel esconde el plano).
export async function listTables(env, inviteId) {
  let results;
  try {
    ({ results } = await env.DB
      .prepare("SELECT id, name, capacity, pos_x, pos_y FROM seating_tables WHERE invite_id = ?")
      .bind(inviteId)
      .all());
  } catch {
    try {
      ({ results } = await env.DB
        .prepare("SELECT id, name, capacity FROM seating_tables WHERE invite_id = ?")
        .bind(inviteId)
        .all());
    } catch {
      return null;
    }
  }
  return results.sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true, sensitivity: "base" }));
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
//   { stage: {x, y}, head: {x, y}, door: {x, y}, scale: { tables, stage, head }, turn: { stage, head } }
// stage = escenario de la música y la banda, head = mesa de los novios, door = la entrada del salón (x e y en %),
// scale = cuánto se agrandó o achicó cada cosa (1 = tamaño normal), turn = si el escenario y la mesa de los novios están
// girados (0 = acostados, 90 = parados). door, scale y turn son opcionales (un guardado
// anterior no los traía). cleanExtras revisa lo que llega: si algo no sirve, devuelve null y no se guarda nada.
// parseExtras lee lo guardado (null si no hay o está mal).
export const MIN_SCALE = 0.7;
export const MAX_SCALE = 1.8;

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
    out.scale = scale;
  }
  if (value.turn !== undefined) {
    const turn = {};
    for (const key of ["stage", "head"]) {
      const n = value.turn?.[key];
      if (n !== 0 && n !== 90) return null;
      turn[key] = n;
    }
    out.turn = turn;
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
