// ------------------------------------------------------------
// Libro de recuerdos (migración 018): mensajes que los invitados dejan para la pareja.
// Los escriben en /libro (página de este sitio) de dos maneras:
//   - con su link personal (?g=código): ya se sabe quién es; solo escribe el mensaje.
//   - con el QR del salón (sin código): escribe su nombre y el mensaje, y pasa Turnstile.
// Solo la pareja los ve, en la pestaña «Recuerdos» de su panel (puede esconderlos o borrarlos).
// Lo traen Boutique y A medida; Clásico solo si pagó el extra (couples.book_extra = 1).
// Queda abierto desde que se entrega hasta 1 mes después de la boda (sin fecha guardada: abierto).
// ------------------------------------------------------------

export const LIMITS = {
  author: 60, // letras del nombre (QR)
  message: 800, // letras del mensaje
  perGuest: 3, // mensajes por invitado con link personal
  perSender: 20, // mensajes por conexión en una hora (QR); alto porque en el salón muchos comparten el wifi
  perWedding: 1000, // mensajes por boda en total
};

const OPEN_DAYS_AFTER = 31; // el libro se cierra 1 mes después de la boda
const BOLIVIA = "-04:00"; // las fechas de /admin son hora de Bolivia

// ¿Ya se corrió la migración 018?
export async function bookReady(env) {
  try {
    await env.DB.prepare("SELECT id, hidden, sender FROM memories LIMIT 1").all();
    return true;
  } catch {
    return false;
  }
}

// ¿Esta boda tiene el libro? Boutique y A medida siempre; Clásico solo con el extra pagado.
export function bookIncluded(couple) {
  const pkg = couple.package || "boutique";
  return pkg !== "clasico" || Number(couple.book_extra) === 1;
}

// Hasta cuándo se pueden dejar mensajes (milisegundos), o null si la boda no tiene fecha (siempre abierto).
export function bookClosesAt(couple) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(String(couple.wedding_date ?? ""));
  if (!m) return null;
  const start = Date.parse(`${m[1]}T${m[2]}:00${BOLIVIA}`);
  return Number.isNaN(start) ? null : start + OPEN_DAYS_AFTER * 24 * 60 * 60 * 1000;
}

export function bookOpen(couple, now = Date.now()) {
  const closes = bookClosesAt(couple);
  return closes === null || now <= closes;
}

// Limpia un texto que escribió un invitado: sin espacios de más ni letras de control; respeta los saltos de línea.
export function cleanText(value, max, keepLines = false) {
  let text = String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "");
  text = keepLines
    ? text.split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim()
    : text.replace(/\s+/g, " ").trim();
  if (text.length < 2 || [...text].length > max) return null;
  return text;
}

// Huella de la conexión (para el límite por conexión). No se guarda la dirección: solo un resumen
// mezclado con la boda y con SESSION_SECRET, que no se puede volver atrás.
export async function senderKey(env, request, inviteId) {
  const ip = request.headers.get("CF-Connecting-IP") || "";
  const data = new TextEncoder().encode(`${ip}|${inviteId}|${env.SESSION_SECRET || ""}`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return [...hash.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Los mensajes de una boda para el panel (los escondidos también, marcados).
export async function listMemories(env, inviteId) {
  const { results } = await env.DB
    .prepare(
      `SELECT id, guest_id, author, message, source, hidden, created_at
       FROM memories WHERE invite_id = ? ORDER BY created_at DESC, id DESC`
    )
    .bind(inviteId)
    .all();
  return results.map((r) => ({ ...r, hidden: r.hidden === 1 }));
}
