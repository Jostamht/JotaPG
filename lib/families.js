// ------------------------------------------------------------
// Familias (migración 010): reglas para crear, buscar y listar las familias de una boda.
// Solo las ve la pareja (y el administrador) en su panel; la invitación nunca las recibe.
// ------------------------------------------------------------

import { normalize } from "./invite-api.js";

export const MAX_FAMILIES_PER_WEDDING = 300;
export const MAX_FAMILY_NAME = 60;
export const MAX_MEMBERS_PER_REQUEST = 200;

// Nombre de familia limpio (espacios de más fuera), o null si no sirve.
export function cleanFamilyName(value) {
  const name = String(value ?? "").trim().replace(/\s+/g, " ");
  if (!name || name.length > MAX_FAMILY_NAME) return null;
  return name;
}

// Las familias de la boda en orden alfabético.
// Devuelve null si la migración 010 todavía no se corrió (así el resto del sitio sigue funcionando).
export async function listFamilies(env, inviteId) {
  let results;
  try {
    ({ results } = await env.DB
      .prepare("SELECT id, name FROM families WHERE invite_id = ?")
      .bind(inviteId)
      .all());
  } catch {
    return null;
  }
  return results.sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true, sensitivity: "base" }));
}

// La familia con ese nombre (sin importar tildes ni mayúsculas), o null.
export function findFamily(families, name, ignoreId = null) {
  const key = normalize(name);
  // Igual que con las mesas: las que se crean en el mismo envío no tienen id (null) y sí cuentan.
  return (
    families.find((f) => !(ignoreId !== null && f.id === ignoreId) && normalize(f.name) === key) || null
  );
}
