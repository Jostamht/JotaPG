// ------------------------------------------------------------
// Reglas para los invitados: se usan al agregar uno, varios o al editar.
// ------------------------------------------------------------

import { normalize } from "./invite-api.js";

export const MAX_GUESTS_PER_WEDDING = 1000;
export const MAX_PER_REQUEST = 500;
export const MIN_PHONE_DIGITS = 7;
export const MAX_PHONE_DIGITS = 15; // el máximo de un número internacional

export function digitsOnly(value) {
  return String(value ?? "").replace(/\D/g, "");
}

// Códigos de país del mundo (1 a 3 dígitos). Solo sirven para saber si los dígitos que
// sobran delante de un número son un código de país de verdad.
const COUNTRY_CODES = new Set(
  (
    "1 7 20 27 30 31 32 33 34 36 39 40 41 43 44 45 46 47 48 49 51 52 53 54 55 56 57 58 60 61 62 63 64 65 66 " +
    "81 82 84 86 90 91 92 93 94 95 98 " +
    "211 212 213 216 218 220 221 222 223 224 225 226 227 228 229 230 231 232 233 234 235 236 237 238 239 " +
    "240 241 242 243 244 245 246 247 248 249 250 251 252 253 254 255 256 257 258 260 261 262 263 264 265 " +
    "266 267 268 269 290 291 297 298 299 350 351 352 353 354 355 356 357 358 359 370 371 372 373 374 375 " +
    "376 377 378 380 381 382 383 385 386 387 389 420 421 423 500 501 502 503 504 505 506 507 508 509 590 " +
    "591 592 593 594 595 596 597 598 599 670 672 673 674 675 676 677 678 679 680 681 682 683 685 686 687 " +
    "688 689 690 691 692 850 852 853 855 856 870 880 960 961 962 963 964 965 966 967 968 970 971 972 973 " +
    "974 975 976 977 992 993 994 995 996 998"
  ).split(" ")
);

// ¿El número que escribió el invitado es el que tiene la pareja en su lista?
// Se comparan solo los dígitos. Vale con o sin el código de país: «71234567» y
// «59171234567» son el mismo número. Pero lo que sobra delante en el más largo tiene que ser
// un código de país real; así no basta con escribir solo el final del número ni con
// inventar dígitos delante.
export function phonesMatch(stored, typed) {
  const a = digitsOnly(stored).replace(/^0+/, "");
  const b = digitsOnly(typed).replace(/^0+/, "");
  if (a.length < MIN_PHONE_DIGITS || b.length < MIN_PHONE_DIGITS) return false;
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (!long.endsWith(short)) return false;
  const code = long.slice(0, long.length - short.length);
  if (!COUNTRY_CODES.has(code)) return false;
  // Aun así, «7» y «1» también son códigos (Rusia y EE. UU.), y un celular de Bolivia empieza con 7:
  // sin esta revisión bastaría escribir el número sin su primer dígito. Por eso, al quitar el
  // código, lo que queda debe tener un largo razonable para un número nacional.
  if (code.length === 1) return short.length === 10; // EE. UU./Canadá y Rusia: 10 dígitos
  if (code.length === 2) return short.length >= 9;
  return short.length >= 8;
}

// Tipo de invitado (migración 013): familia, pareja o soltero. Se acepta en español o en inglés.
export const HOUSEHOLDS = ["family", "couple", "single"];
const HOUSEHOLD_WORDS = {
  familia: "family", family: "family",
  pareja: "couple", couple: "couple",
  soltero: "single", soltera: "single", solo: "single", sola: "single", single: "single",
};

// Devuelve el código del tipo, null si viene vacío (sin tipo) o false si no es ninguno de los tres.
export function parseHousehold(value) {
  if (value === null || value === undefined) return null;
  const text = normalize(value);
  if (text === "") return null;
  return HOUSEHOLD_WORDS[text] ?? false;
}

// ¿Ya se corrió la migración 013? (Así el panel y la API siguen funcionando antes de correrla.)
export async function householdReady(env) {
  try {
    await env.DB.prepare("SELECT household FROM guests LIMIT 1").all();
    return true;
  } catch {
    return false;
  }
}

// Niños y bebés (migración 014): de los pases de un invitado, cuántos son niños y cuántos bebés; el resto son adultos.
// Siempre queda al menos un adulto (la persona de la invitación).
function parseCount(value) {
  if (value === null || value === undefined || String(value).trim() === "") return 0;
  const n = Number(String(value).trim());
  return Number.isInteger(n) && n >= 0 && n <= 9 ? n : false;
}

// ¿Ya se corrió la migración 014?
// ¿Ya se corrió la migración 015 (lo enviado por WhatsApp se guarda en la base)?
export async function whatsappReady(env) {
  try {
    await env.DB.prepare("SELECT invite_sent_at, reminder_sent_at FROM guests LIMIT 1").all();
    return true;
  } catch {
    return false;
  }
}

export async function agesReady(env) {
  try {
    await env.DB.prepare("SELECT children, infants FROM guests LIMIT 1").all();
    return true;
  } catch {
    return false;
  }
}

// Revisa y limpia un invitado que llega del navegador.
// Devuelve { guest } si está bien, o { error } con el motivo.
export function cleanGuest(raw) {
  const name = String(raw?.name ?? "").trim().replace(/\s+/g, " ");
  if (!name || name.length > 100) return { error: "invalid_name" };

  // La invitación busca por nombre y apellido, así que hacen falta al menos dos palabras.
  if (name.split(" ").length < 2) return { error: "name_needs_surname" };

  const rawPasses = raw?.passes === undefined || raw?.passes === null ? 1 : raw.passes;
  const passes = Number(String(rawPasses).trim());
  if (!Number.isInteger(passes) || passes < 1 || passes > 10) return { error: "invalid_passes" };

  // El celular completo, solo dígitos (se aceptan espacios, guiones y el +).
  const phone = digitsOnly(raw?.phone);
  if (phone.length < MIN_PHONE_DIGITS || phone.length > MAX_PHONE_DIGITS) {
    return { error: "invalid_phone" };
  }

  // El tipo es opcional: si no viene la clave, no se toca; si viene vacío, se quita.
  const guest = { name, passes, phone };
  if (raw?.household !== undefined) {
    const household = parseHousehold(raw.household);
    if (household === false) return { error: "invalid_household" };
    guest.household = household;
  }
  // Niños y bebés (opcional): si viene alguno de los dos, se guardan los dos (lo que falta cuenta como 0).
  if (raw?.children !== undefined || raw?.infants !== undefined) {
    const children = parseCount(raw.children);
    const infants = parseCount(raw.infants);
    if (children === false || infants === false) return { error: "invalid_ages" };
    if (children + infants > passes - 1) return { error: "ages_exceed_passes" };
    guest.children = children;
    guest.infants = infants;
  }
  return { guest };
}

// ¿Ya hay alguien con ese nombre (sin importar tildes ni mayúsculas)?
// Dos invitados con el mismo nombre harían que ninguno pudiera confirmar.
export function findDuplicate(guests, name, ignoreId = null) {
  const key = normalize(name);
  // ignoreId es el invitado que se está editando (no cuenta contra sí mismo).
  // Los que se agregan en el mismo envío todavía no tienen id y sí cuentan.
  return (
    guests.find((g) => !(ignoreId !== null && g.id === ignoreId) && normalize(g.name) === key) || null
  );
}

// Código privado del link personal de un invitado: 16 letras y números al azar (8 bytes en hexadecimal).
// Es el mismo formato que crea la migración 007 para los invitados que ya existían
// (lib/invite-api.js lo revisa con GUEST_CODE_PATTERN).
export function makeGuestCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// El INSERT de un invitado. La columna de la mesa (table_id, migración 009) solo se incluye si el
// invitado trae mesa (o familia), así guardar invitados sin mesa funciona igual aunque la migración no se haya corrido.
function guestInsert(env, inviteId, g, withCode) {
  const columns = ["invite_id", "name", "passes", "phone"];
  const values = [inviteId, g.name, g.passes, g.phone];
  if (withCode) {
    columns.push("guest_code");
    values.push(makeGuestCode());
  }
  if (g.table_id) {
    columns.push("table_id");
    values.push(g.table_id);
  }
  // Igual con la familia (family_id, migración 010).
  if (g.family_id) {
    columns.push("family_id");
    values.push(g.family_id);
  }
  // Y con el tipo (household, migración 013).
  if (g.household) {
    columns.push("household");
    values.push(g.household);
  }
  // Y con niños y bebés (children, infants, migración 014).
  if (g.children || g.infants) {
    columns.push("children", "infants");
    values.push(g.children ?? 0, g.infants ?? 0);
  }
  return env.DB
    .prepare(`INSERT INTO guests (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`)
    .bind(...values);
}

// Guarda invitados nuevos, cada uno con su código (y su mesa, si traen). Si la migración 007 todavía no se corrió
// (no existe la columna guest_code), se guardan sin código y todo sigue funcionando; la migración
// les crea el código después.
export async function insertGuests(env, inviteId, guests) {
  try {
    await env.DB.batch(guests.map((g) => guestInsert(env, inviteId, g, true)));
  } catch (err) {
    if (!/guest_code/i.test(String(err?.message ?? err))) throw err;
    await env.DB.batch(guests.map((g) => guestInsert(env, inviteId, g, false)));
  }
}

export async function listGuests(env, inviteId) {
  const { results } = await env.DB
    .prepare("SELECT id, name, passes, phone FROM guests WHERE invite_id = ?")
    .bind(inviteId)
    .all();
  return results;
}
