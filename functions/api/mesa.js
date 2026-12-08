// GET /api/mesa?b=<invite_id>&k=<llave> — «Busca tu mesa», la página pública del QR de la entrada.
//   Sin q: los nombres de la pareja y el plano del salón (nombre y lugar de cada mesa; nada de quién se sienta dónde).
//   Con q (lo que escribió el invitado): { matches: [ { name, table } ] } o { too_many: true }.
//     table = { id, name, head } o null si todavía no tiene mesa. Los que dijeron que no vienen no aparecen.
// Nunca devuelve celulares, pases, respuestas ni la lista completa. Solo Boutique y A medida (Clásico: 404).

import { jsonResponse } from "../../lib/session.js";
import { listTables, layoutReady, parseExtras } from "../../lib/tables.js";
import { coupleForTableFinder, searchGuests } from "../../lib/table-finder.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const couple = await coupleForTableFinder(env, String(url.searchParams.get("b") || "").trim(), String(url.searchParams.get("k") || "").trim());
  if (!couple) return jsonResponse({ error: "not_found" }, 404);

  const tables = await listTables(env, couple.invite_id);
  if (tables === null) return jsonResponse({ error: "not_found" }, 404);

  const query = url.searchParams.get("q");
  if (query === null) {
    const layout = await layoutReady(env);
    return jsonResponse({
      names: couple.names,
      wedding_date: couple.wedding_date ?? null,
      layout_ready: layout,
      extras_ready: "plan_extras" in couple,
      plan_extras: parseExtras(couple.plan_extras),
      tables: tables.map((t) => ({ id: t.id, name: t.name, head: t.head, pos_x: t.pos_x ?? null, pos_y: t.pos_y ?? null })),
    });
  }

  if (query.length > 80) return jsonResponse({ matches: [] });
  const { results } = await env.DB
    .prepare(
      `SELECT g.name, g.table_id FROM guests g
       LEFT JOIN rsvps r ON r.guest_id = g.id
       WHERE g.invite_id = ? AND (r.attending IS NULL OR r.attending = 1)`
    )
    .bind(couple.invite_id)
    .all();
  const found = searchGuests(results, query);
  if (found.too_many) return jsonResponse({ too_many: true });

  const byId = new Map(tables.map((t) => [t.id, t]));
  const matches = found.matches
    .map((g) => {
      const t = byId.get(g.table_id);
      return { name: g.name, table: t ? { id: t.id, name: t.name, head: t.head } : null };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  return jsonResponse({ matches });
}
