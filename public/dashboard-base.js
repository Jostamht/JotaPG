// Panel de la boda: muestra los invitados con su estado y deja agregar, editar y borrar.
// Si no hay sesión iniciada, manda a la página de entrada.
// El administrador llega aquí desde /admin con ?c=nombre-corto-de-la-boda.

const C = new URLSearchParams(window.location.search).get("c");
const Q = C ? "?c=" + encodeURIComponent(C) : "";

const ESTADOS = {
  confirmed: "Confirmó",
  declined: "No viene",
  pending: "Sin responder",
};

// Tipo de invitado (migración 013): la clave que guarda el servidor y cómo se ve en pantalla.
const TIPOS = { family: "Familia", couple: "Pareja", single: "Soltero" };

const MENSAJES = {
  invalid_name: "Falta el nombre.",
  name_needs_surname: "Escribe nombre y apellido, así lo encuentran en la invitación.",
  invalid_passes: "El número de invitados debe ser del 1 al 10.",
  invalid_phone: "Escribe el número de celular completo (de 7 a 15 dígitos). Es lo que el invitado usa para confirmar.",
  duplicate_name: "Ya hay un invitado con ese nombre. Agrega un apellido o una inicial para distinguirlos.",
  guest_limit: "Se llegó al máximo de 1000 invitados por boda.",
  too_many: "Son demasiados a la vez. Agrégalos en grupos de 500.",
  guest_not_found: "Ese invitado ya no está en la lista.",
  invalid_seats: "No se pudo sentar a todos a la vez. Recarga la página e inténtalo otra vez.",
  forbidden: "No tienes permiso para hacer eso.",
  invalid_table_name: "Escribe el nombre de la mesa (hasta 40 letras).",
  table_name_taken: "Ya hay una mesa con ese nombre.",
  head_table_exists: "La mesa de los novios ya existe.",
  head_table_name_taken: "Ya tienes otra mesa llamada «Mesa de los novios». Cámbiale el nombre para usar la mesa de los novios.",
  invalid_head_seats: "Los lugares para familia o amigos deben ser de 0 a 20.",
  head_table_migration_needed: "Para sentar gente con los novios falta un paso en la base de datos (la migración 017). Avisa a quien administra JotaPG.",
  table_limit: "Se llegó al máximo de 100 mesas por boda.",
  table_not_found: "Esa mesa ya no existe.",
  invalid_capacity: "Los lugares deben ser un número del 1 al 100 (o déjalo vacío si no hay límite).",
  invalid_family_name: "Escribe el nombre de la familia (hasta 60 letras).",
  family_name_taken: "Ya hay una familia con ese nombre.",
  family_limit: "Se llegó al máximo de 300 familias por boda.",
  family_not_found: "Esa familia ya no existe.",
  invalid_ages: "Niños y bebés deben ser números enteros (0 o más).",
  ages_exceed_passes: "Niños y bebés no pueden ser todos sus invitados: al menos uno va como adulto.",
  ages_migration_needed: "Para marcar niños y bebés falta un paso en la base de datos (la migración 014). Avisa a quien administra JotaPG.",
  invalid_household: "El tipo debe ser Familia, Pareja o Soltero (o déjalo vacío).",
  household_migration_needed: "Para marcar si es familia, pareja o soltero falta un paso en la base de datos (la migración 013). Avisa a quien administra JotaPG.",
  families_migration_needed: "Para usar las familias falta un paso en la base de datos (la migración 010). Avisa a quien administra JotaPG.",
  invalid_layout: "No se pudo guardar el plano. Inténtalo otra vez.",
  layout_migration_needed: "Para guardar el plano falta un paso en la base de datos (la migración 011). Avisa a quien administra JotaPG.",
  layout_extras_migration_needed: "Para guardar el escenario y la mesa de los novios falta un paso en la base de datos (la migración 012). Avisa a quien administra JotaPG.",
  memory_not_found: "Ese mensaje ya no está en el libro.",
  book_migration_needed: "Para usar el libro de recuerdos falta un paso en la base de datos (la migración 018). Avisa a quien administra JotaPG.",
  tables_migration_needed: "Para usar las mesas falta un paso en la base de datos (la migración 009). Avisa a quien administra JotaPG.",
};
const GENERICO = "Algo salió mal. Inténtalo otra vez en un momento.";

let invitados = [];
let enlaceInvitacion = "";
let nombresPareja = "";
let idBoda = "";
let panelSimple = false; // true = paquete Clásico: solo la lista, el link de cada invitado y quién confirmó
let whatsappListo = false;
let whatsappEnBase = false; // true = la migración 015 ya se corrió: lo enviado por WhatsApp se guarda en la base (y se ve desde cualquier aparato)
let mesas = []; // las mesas de la boda: { id, name, capacity, head } (head = la mesa de los novios, va primero)
let mesaNoviosLista = false; // false = la migración 017 todavía no se corrió: la mesa de los novios es solo un dibujo del plano
let familias = []; // las familias de la boda: { id, name }
let edadesListas = false; // false = la migración 014 todavía no se corrió: se esconden niños y bebés
let hogaresListos = false; // false = la migración 013 todavía no se corrió: se esconde el tipo (Familia, Pareja, Soltero)
let familiasListas = false; // false = la migración 010 todavía no se corrió: se esconde todo lo de familias
let planoExtrasListos = false; // false = la migración 012 todavía no se corrió: el plano no muestra el escenario, la mesa de los novios ni la entrada, ni los tamaños
let planoExtras = null; // lo guardado aparte de las mesas: { stage: {x, y}, head: {x, y}, door?: {x, y}, scale?: { tables, stage, head } } (null = sin mover)
let planoListo = false; // false = la migración 011 todavía no se corrió: se esconde el plano del salón
let mesasListas = false; // false = la migración 009 todavía no se corrió: se esconde todo lo de mesas

// --- Pedidos al servidor -------------------------------------------------

async function pedir(ruta, metodo = "GET", cuerpo) {
  const opciones = { method: metodo, headers: {} };
  if (cuerpo !== undefined) {
    opciones.headers["Content-Type"] = "application/json";
    opciones.body = JSON.stringify(cuerpo);
  }
  let res;
  try {
    res = await fetch(ruta + Q, opciones);
  } catch {
    return { ok: false, status: 0, datos: { error: "network" } };
  }
  if (res.status === 401) {
    window.location.href = "/login";
    return { ok: false, status: 401, datos: {} };
  }
  const datos = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, datos };
}

function mensajeDe(datos) {
  if (datos.error === "network") return "No pudimos conectarnos. Revisa tu internet.";
  if (datos.error === "passes_below_confirmed") {
    return `Ya confirmó ${datos.confirmed} personas, no puedes dejarle menos invitados.`;
  }
  return MENSAJES[datos.error] || GENERICO;
}

// --- Dibujar -------------------------------------------------------------

// textContent evita que un invitado pueda meter código en la página
function celda(texto, etiqueta) {
  const td = document.createElement("td");
  td.textContent = texto;
  // En el celular cada fila se vuelve una tarjeta: la etiqueta dice qué es cada dato
  // y las celdas vacías (—) se esconden.
  if (etiqueta) td.dataset.label = etiqueta;
  if (texto === "—") td.classList.add("empty");
  return td;
}

function dibujarFilas(tbody, filas) {
  tbody.replaceChildren();
  for (const celdas of filas) {
    const fila = document.createElement("tr");
    for (const texto of celdas) fila.appendChild(celda(texto));
    tbody.appendChild(fila);
  }
}

function boton(texto, clases, alHacerClic, etiqueta) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn-small " + clases;
  b.textContent = texto;
  if (etiqueta) b.setAttribute("aria-label", etiqueta);
  b.addEventListener("click", alHacerClic);
  return b;
}

function notas(g) {
  const partes = [];
  // Invitados cargados cuando bastaban los últimos 4 dígitos: hay que completar el número.
  if (g.phone.replace(/\D/g, "").length < 7) partes.push("⚠ Falta el celular completo");
  if (g.message) partes.push("“" + g.message + "”");
  return partes.join(" · ") || "—";
}
