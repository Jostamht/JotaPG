// POST /api/whatsapp-sent — anota que se mandó la invitación o el recordatorio por WhatsApp.
// Cuerpo: { step: "invite" | "reminder", guest_ids: [1, 2, ...] }
// Solo se anotan invitados de la boda de quien pide; la primera fecha se conserva.
// Si la migración 015 todavía no se corrió responde 500 whatsapp_migration_needed (el panel sigue guardando en el navegador).

import { jsonResponse } from "../../lib/session.js";
import { resolveInvite } from "../../lib/auth.js";
import { whatsappReady } from "../../lib/guests.js";

const MAX_IDS = 500;

export async function onRequestPost({ request, env }) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return error;

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  const column = data.step === "invite" ? "invite_sent_at" : data.step === "reminder" ? "reminder_sent_at" : null;
  if (!column) return jsonResponse({ error: "invalid_step" }, 400);
  const ids = Array.isArray(data.guest_ids) ? [...new Set(data.guest_ids.map(Number))] : [];
  if (ids.length === 0 || ids.length > MAX_IDS || !ids.every((id) => Number.isInteger(id) && id > 0)) {
    return jsonResponse({ error: "invalid_guests" }, 400);
  }
  if (!(await whatsappReady(env))) return jsonResponse({ error: "whatsapp_migration_needed" }, 500);

  await env.DB.batch(
    ids.map((id) =>
      env.DB
        .prepare(`UPDATE guests SET ${column} = COALESCE(${column}, datetime('now')) WHERE id = ? AND invite_id = ?`)
        .bind(id, couple.invite_id)
    )
  );
  return jsonResponse({ ok: true });
}
