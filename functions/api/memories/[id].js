// PUT    /api/memories/:id — esconde o vuelve a mostrar un mensaje del libro de recuerdos ({ hidden: true | false }).
// DELETE /api/memories/:id — borra el mensaje para siempre.
// Siempre se busca dentro de la boda de quien pide: nadie puede tocar mensajes de otra.

import { jsonResponse } from "../../../lib/session.js";
import { resolveInvite } from "../../../lib/auth.js";
import { bookReady } from "../../../lib/memories.js";

function memoryId(params) {
  const id = Number(params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// La boda de quien pide y el mensaje, o la respuesta de error.
async function find(request, env, params) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return { error };
  if (!(await bookReady(env))) return { error: jsonResponse({ error: "book_migration_needed" }, 500) };
  const id = memoryId(params);
  const row = id
    ? await env.DB.prepare("SELECT id FROM memories WHERE id = ? AND invite_id = ?").bind(id, couple.invite_id).first()
    : null;
  if (!row) return { error: jsonResponse({ error: "memory_not_found" }, 404) };
  return { id, couple };
}

export async function onRequestPut({ request, env, params }) {
  const { error, id } = await find(request, env, params);
  if (error) return error;

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }
  if (typeof data.hidden !== "boolean") return jsonResponse({ error: "invalid_hidden" }, 400);

  await env.DB.prepare("UPDATE memories SET hidden = ? WHERE id = ?").bind(data.hidden ? 1 : 0, id).run();
  return jsonResponse({ ok: true, id, hidden: data.hidden });
}

export async function onRequestDelete({ request, env, params }) {
  const { error, id } = await find(request, env, params);
  if (error) return error;
  await env.DB.prepare("DELETE FROM memories WHERE id = ?").bind(id).run();
  return jsonResponse({ ok: true });
}
