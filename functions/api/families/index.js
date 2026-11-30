// POST /api/families — crea una familia de la boda.
// Cuerpo: { name }

import { jsonResponse } from "../../../lib/session.js";
import { resolveInvite } from "../../../lib/auth.js";
import { cleanFamilyName, findFamily, listFamilies, MAX_FAMILIES_PER_WEDDING } from "../../../lib/families.js";

export async function onRequestPost({ request, env }) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return error;

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  const name = cleanFamilyName(data.name);
  if (!name) return jsonResponse({ error: "invalid_family_name" }, 400);

  const families = await listFamilies(env, couple.invite_id);
  if (families === null) return jsonResponse({ error: "families_migration_needed" }, 500);
  if (findFamily(families, name)) return jsonResponse({ error: "family_name_taken" }, 409);
  if (families.length >= MAX_FAMILIES_PER_WEDDING) return jsonResponse({ error: "family_limit" }, 400);

  const result = await env.DB
    .prepare("INSERT INTO families (invite_id, name) VALUES (?, ?)")
    .bind(couple.invite_id, name)
    .run();

  return jsonResponse({ id: result.meta.last_row_id, name }, 201);
}
