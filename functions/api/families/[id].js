// PUT    /api/families/:id — cambia el nombre de una familia ({ name }).
// DELETE /api/families/:id — borra la familia; sus miembros quedan sin familia (no se borran).
// Siempre se busca dentro de la boda de quien pide: nadie puede tocar familias de otra.

import { jsonResponse } from "../../../lib/session.js";
import { resolveInvite } from "../../../lib/auth.js";
import { cleanFamilyName, findFamily, listFamilies } from "../../../lib/families.js";

function familyId(params) {
  const id = Number(params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function onRequestPut({ request, env, params }) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return error;

  const id = familyId(params);
  if (!id) return jsonResponse({ error: "family_not_found" }, 404);

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  const families = await listFamilies(env, couple.invite_id);
  if (families === null) return jsonResponse({ error: "families_migration_needed" }, 500);
  if (!families.some((f) => f.id === id)) return jsonResponse({ error: "family_not_found" }, 404);

  const name = cleanFamilyName(data.name);
  if (!name) return jsonResponse({ error: "invalid_family_name" }, 400);
  if (findFamily(families, name, id)) return jsonResponse({ error: "family_name_taken" }, 409);

  await env.DB
    .prepare("UPDATE families SET name = ? WHERE id = ? AND invite_id = ?")
    .bind(name, id, couple.invite_id)
    .run();

  return jsonResponse({ id, name });
}

export async function onRequestDelete({ request, env, params }) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return error;

  const id = familyId(params);
  if (!id) return jsonResponse({ error: "family_not_found" }, 404);

  const families = await listFamilies(env, couple.invite_id);
  if (families === null) return jsonResponse({ error: "families_migration_needed" }, 500);
  if (!families.some((f) => f.id === id)) return jsonResponse({ error: "family_not_found" }, 404);

  // Primero se sueltan sus miembros (quedan sin familia), luego se borra la familia.
  await env.DB.batch([
    env.DB.prepare("UPDATE guests SET family_id = NULL WHERE family_id = ? AND invite_id = ?").bind(id, couple.invite_id),
    env.DB.prepare("DELETE FROM families WHERE id = ? AND invite_id = ?").bind(id, couple.invite_id),
  ]);

  return jsonResponse({ ok: true });
}
