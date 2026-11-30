// ------------------------------------------------------------
// Mesas de la fiesta (migración 009): reglas para crear, buscar y listar las mesas de una boda.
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

// Las mesas de la boda en orden natural («Mesa 2» antes que «Mesa 10»).
// Devuelve null si la migración 009 todavía no se corrió (así el resto del sitio sigue funcionando).
export async function listTables(env, inviteId) {
  let results;
  try {
    ({ results } = await env.DB
      .prepare("SELECT id, name, capacity FROM seating_tables WHERE invite_id = ?")
      .bind(inviteId)
      .all());
  } catch {
    return null;
  }
  return results.sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true, sensitivity: "base" }));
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
