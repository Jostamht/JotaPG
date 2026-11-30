// PUT /api/family-members — mete a varios invitados en una familia, o los saca de ella.
// Cuerpo: { guest_ids: [1, 2, ...], family_id }   (family_id null = sin familia)
// Los invitados y la familia tienen que ser de la boda de quien pide. Todo o nada.

import { jsonResponse } from "../../lib/session.js";
import { resolveInvite } from "../../lib/auth.js";
import { listFamilies, MAX_MEMBERS_PER_REQUEST } from "../../lib/families.js";

export async function onRequestPut({ request, env }) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return error;

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  const ids = Array.isArray(data.guest_ids) ? [...new Set(data.guest_ids.map(Number))] : [];
  if (ids.length === 0 || ids.length > MAX_MEMBERS_PER_REQUEST || ids.some((n) => !Number.isInteger(n) || n < 1)) {
    return jsonResponse({ error: "guest_not_found" }, 404);
  }

  let familyId = null;
  if (data.family_id !== null && data.family_id !== undefined && data.family_id !== "") {
    familyId = Number(data.family_id);
    if (!Number.isInteger(familyId) || familyId < 1) return jsonResponse({ error: "family_not_found" }, 404);
  }

  const families = await listFamilies(env, couple.invite_id);
  if (families === null) return jsonResponse({ error: "families_migration_needed" }, 500);
  if (familyId !== null && !families.some((f) => f.id === familyId)) {
    return jsonResponse({ error: "family_not_found" }, 404);
  }

  const marks = ids.map(() => "?").join(", ");
  const { results } = await env.DB
    .prepare(`SELECT id FROM guests WHERE invite_id = ? AND id IN (${marks})`)
    .bind(couple.invite_id, ...ids)
    .all();
  if (results.length !== ids.length) return jsonResponse({ error: "guest_not_found" }, 404);

  await env.DB
    .prepare(`UPDATE guests SET family_id = ? WHERE invite_id = ? AND id IN (${marks})`)
    .bind(familyId, couple.invite_id, ...ids)
    .run();

  return jsonResponse({ ok: true });
}
