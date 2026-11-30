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

const MENSAJES = {
  invalid_name: "Falta el nombre.",
  name_needs_surname: "Escribe nombre y apellido, así lo encuentran en la invitación.",
  invalid_passes: "Los pases deben ser un número del 1 al 10.",
  invalid_phone: "Escribe el número de celular completo (de 7 a 15 dígitos). Es lo que el invitado usa para confirmar.",
  duplicate_name: "Ya hay un invitado con ese nombre. Agrega un apellido o una inicial para distinguirlos.",
  guest_limit: "Se llegó al máximo de 1000 invitados por boda.",
  too_many: "Son demasiados a la vez. Agrégalos en grupos de 500.",
  guest_not_found: "Ese invitado ya no está en la lista.",
  forbidden: "No tienes permiso para hacer eso.",
  invalid_table_name: "Escribe el nombre de la mesa (hasta 40 letras).",
  table_name_taken: "Ya hay una mesa con ese nombre.",
  table_limit: "Se llegó al máximo de 100 mesas por boda.",
  table_not_found: "Esa mesa ya no existe.",
  invalid_capacity: "Los lugares deben ser un número del 1 al 100 (o déjalo vacío si no hay límite).",
  invalid_family_name: "Escribe el nombre de la familia (hasta 60 letras).",
  family_name_taken: "Ya hay una familia con ese nombre.",
  family_limit: "Se llegó al máximo de 300 familias por boda.",
  family_not_found: "Esa familia ya no existe.",
  families_migration_needed: "Para usar las familias falta un paso en la base de datos (la migración 010). Avisa a quien administra JotaPG.",
  tables_migration_needed: "Para usar las mesas falta un paso en la base de datos (la migración 009). Avisa a quien administra JotaPG.",
};
const GENERICO = "Algo salió mal. Inténtalo otra vez en un momento.";

let invitados = [];
let enlaceInvitacion = "";
let nombresPareja = "";
let idBoda = "";
let modoConfirmacion = "typed"; // cómo confirman los invitados de esta boda: typed, link o both
let whatsappListo = false;
let mesas = []; // las mesas de la boda: { id, name, capacity }
let familias = []; // las familias de la boda: { id, name }
let familiasListas = false; // false = la migración 010 todavía no se corrió: se esconde todo lo de familias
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
    return `Ya confirmó ${datos.confirmed} personas, no puedes dejarle menos pases.`;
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

// --- WhatsApp --------------------------------------------------------------
// El mensaje, el código de país y a quién ya se le envió se guardan en este navegador.

const MENSAJE_ORIGINAL =
  "¡Hola {nombre}! Con mucho cariño te invitamos a nuestra boda. Aquí está tu invitación: {enlace}\n\n" +
  "Para confirmar tu asistencia, escribe tu nombre y tu número de celular completo.\n\n{pareja}";
// Para las bodas con link personal: el invitado no escribe nada, el link ya lo identifica.
const MENSAJE_LINK_ORIGINAL =
  "¡Hola {nombre}! Con mucho cariño te invitamos a nuestra boda. Esta es tu invitación personal: {enlace}\n\n" +
  "Ahí mismo puedes confirmar tu asistencia, sin escribir nada más.\n\n{pareja}";
const CODIGO_ORIGINAL = "591";

// Con link personal (boda "link" o "both") el mensaje de cada invitado lleva SU link; si no,
// lleva el link general de la invitación. Cada forma guarda su propio mensaje en este navegador.
function conLinkPersonal() {
  return modoConfirmacion === "link" || modoConfirmacion === "both";
}
function mensajeOriginal() {
  return conLinkPersonal() ? MENSAJE_LINK_ORIGINAL : MENSAJE_ORIGINAL;
}
function claveMensaje() {
  return conLinkPersonal() ? "jp-wa-mensaje-link" : "jp-wa-mensaje";
}
function enlaceDe(g) {
  if (conLinkPersonal() && g.guest_code) return `${enlaceInvitacion}/?g=${encodeURIComponent(g.guest_code)}`;
  return enlaceInvitacion;
}

function guardado(clave, porDefecto) {
  try {
    return localStorage.getItem(clave) ?? porDefecto;
  } catch {
    return porDefecto;
  }
}
function guardar(clave, valor) {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    // Sin almacenamiento el mensaje funciona igual, solo no se recuerda.
  }
}

function enviados() {
  try {
    return new Set(JSON.parse(guardado("jp-wa-enviados-" + idBoda, "[]")));
  } catch {
    return new Set();
  }
}

function numeroWhatsApp(celular) {
  const codigo = document.getElementById("wa-country").value.replace(/\D/g, "");
  let d = celular.replace(/\D/g, "").replace(/^0+/, "");
  if (d.length < 7) return "";
  if (codigo && !(d.startsWith(codigo) && d.length >= codigo.length + 7)) d = codigo + d;
  return d;
}

function mensajePara(g) {
  const primerNombre = g.name.trim().split(/\s+/)[0];
  return document
    .getElementById("wa-message")
    .value.replaceAll("{nombre}", primerNombre)
    .replaceAll("{enlace}", enlaceDe(g))
    .replaceAll("{pareja}", nombresPareja);
}

function botonWhatsApp(g) {
  const numero = numeroWhatsApp(g.phone);
  if (!numero) return null;
  const a = document.createElement("a");
  a.className = "btn-small btn-wa";
  a.href = `https://wa.me/${numero}?text=${encodeURIComponent(mensajePara(g))}`;
  a.target = "_blank";
  a.rel = "noopener";
  a.setAttribute("aria-label", "Enviar invitación por WhatsApp a " + g.name);
  const yaSeEnvio = enviados().has(g.id);
  const marcarEnviado = () => {
    a.textContent = "✓ Enviado";
    a.classList.add("sent");
    a.title = "Ya se abrió el mensaje para esta persona. Toca para enviarlo otra vez.";
  };
  if (yaSeEnvio) marcarEnviado();
  else a.textContent = "WhatsApp";
  a.addEventListener("click", () => {
    const lista = enviados();
    lista.add(g.id);
    guardar("jp-wa-enviados-" + idBoda, JSON.stringify([...lista]));
    marcarEnviado();
  });
  return a;
}

// Botón "Copiar link": copia el link personal de ese invitado (solo en bodas con link personal).
function botonCopiarLink(g) {
  if (!conLinkPersonal() || !g.guest_code) return null;
  return boton(
    "Copiar link",
    "btn-ghost",
    async (evento) => {
      const enlace = enlaceDe(g);
      const b = evento.currentTarget;
      try {
        await navigator.clipboard.writeText(enlace);
        const antes = b.textContent;
        b.textContent = "✓ Copiado";
        setTimeout(() => { b.textContent = antes; }, 2000);
      } catch {
        // Si el navegador no deja copiar solo, se muestra el link para copiarlo a mano.
        await mostrarTexto("Copia el link de " + g.name, enlace);
      }
    },
    "Copiar el link personal de " + g.name
  );
}

function prepararWhatsApp() {
  const mensaje = document.getElementById("wa-message");
  const pais = document.getElementById("wa-country");
  mensaje.value = guardado(claveMensaje(), mensajeOriginal());
  pais.value = guardado("jp-wa-pais", CODIGO_ORIGINAL);
  mensaje.addEventListener("input", () => {
    guardar(claveMensaje(), mensaje.value);
    dibujarTabla();
  });
  pais.addEventListener("input", () => {
    pais.value = pais.value.replace(/\D/g, "");
    guardar("jp-wa-pais", pais.value);
    dibujarTabla();
  });
  document.getElementById("wa-reset").addEventListener("click", () => {
    mensaje.value = mensajeOriginal();
    guardar(claveMensaje(), mensajeOriginal());
    dibujarTabla();
  });
}

function normalizar(texto) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function dibujarTabla() {
  const busqueda = normalizar(document.getElementById("filter").value.trim());
  const filtro = familiasListas ? document.getElementById("family-filter").value : "";
  const visibles = invitados.filter(
    (g) =>
      (!busqueda || normalizar(g.name).includes(busqueda)) &&
      (filtro === "" || (filtro === "none" ? g.family_id === null : String(g.family_id) === filtro))
  );

  const tbody = document.getElementById("rows");
  tbody.replaceChildren();
  for (const g of visibles) {
    const fila = document.createElement("tr");
    fila.appendChild(celda(g.name));
    fila.appendChild(celda(g.phone || "—", "Celular")).classList.add("phone");
    fila.appendChild(celda(g.passes, "Pases"));

    const estado = document.createElement("td");
    const pastilla = document.createElement("span");
    pastilla.className = "pill " + g.status;
    pastilla.textContent = ESTADOS[g.status];
    estado.appendChild(pastilla);
    fila.appendChild(estado);

    fila.appendChild(celda(g.status === "confirmed" ? `${g.guests_count} de ${g.passes}` : "—", "Vienen"));
    if (familiasListas) fila.appendChild(celda(nombreDeFamilia(g.family_id) || "—", "Familia"));
    if (mesasListas) fila.appendChild(celda(nombreDeMesa(g.table_id) || "—", "Mesa"));
    fila.appendChild(celda(notas(g), "Notas"));

    const acciones = document.createElement("td");
    acciones.className = "actions";
    const wa = botonWhatsApp(g);
    if (wa) acciones.appendChild(wa);
    const copiarLink = botonCopiarLink(g);
    if (copiarLink) acciones.appendChild(copiarLink);
    acciones.appendChild(boton("Editar", "btn-ghost", () => abrirEdicion(g), "Editar a " + g.name));
    acciones.appendChild(boton("Eliminar", "btn-danger", () => eliminar(g), "Eliminar a " + g.name));
    fila.appendChild(acciones);

    tbody.appendChild(fila);
  }

  document.getElementById("table").hidden = visibles.length === 0;
  document.getElementById("no-match").hidden = !((busqueda || filtro) && invitados.length > 0 && visibles.length === 0);
}

// --- Descargar la lista ----------------------------------------------------------

// Arma el archivo de Excel (.xlsx) con TODOS los invitados, no solo los que se ven en la búsqueda.
// Lo escribe public/xlsx.js en el navegador; no se manda nada al servidor.
function descargarLista() {
  // Las columnas "Familia" y "Mesa" solo van si sus migraciones (010 y 009) ya se corrieron.
  const filas = [
    [
      "Invitado",
      "Celular",
      "Pases",
      "Estado",
      "Personas que vienen",
      ...(familiasListas ? ["Familia"] : []),
      ...(mesasListas ? ["Mesa"] : []),
      "Mensaje",
    ],
  ];
  for (const g of invitados) {
    filas.push([
      g.name,
      g.phone || "", // texto, para que Excel no le cambie el formato al número
      g.passes,
      ESTADOS[g.status],
      g.status === "confirmed" ? g.guests_count : 0,
      ...(familiasListas ? [nombreDeFamilia(g.family_id)] : []),
      ...(mesasListas ? [nombreDeMesa(g.table_id)] : []),
      g.message || "",
    ]);
  }
  const archivo = window.crearXlsx({
    hoja: "Invitados",
    anchos: [28, 16, 8, 16, 20, ...(familiasListas ? [22] : []), ...(mesasListas ? [18] : []), 50],
    filas,
  });

  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = "invitados-" + (idBoda || "boda") + ".xlsx";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

document.getElementById("download-xlsx").addEventListener("click", descargarLista);

// --- Cuenta regresiva ----------------------------------------------------------

let reloj = null;

function fechaDeBoda(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(texto || "");
  if (!m) return null;
  const [a, mes, d, h, min] = m.slice(1).map(Number);
  return new Date(a, mes - 1, d, h, min);
}

function dosCifras(n) {
  return String(n).padStart(2, "0");
}

function prepararCuentaRegresiva(texto) {
  clearInterval(reloj);
  const caja = document.getElementById("countdown");
  const boda = fechaDeBoda(texto);
  caja.hidden = !boda;
  if (!boda) return;

  document.getElementById("cd-date").textContent =
    boda.toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) +
    " · " +
    boda.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });

  const cuadricula = document.getElementById("cd-grid");
  const mensaje = document.getElementById("cd-message");
  const rotulo = document.getElementById("cd-kicker");

  function actualizar() {
    const falta = boda.getTime() - Date.now();
    if (falta > 0) {
      const seg = Math.floor(falta / 1000);
      const dias = Math.floor(seg / 86400);
      cuadricula.hidden = false;
      mensaje.hidden = true;
      rotulo.textContent = "Faltan para la boda";
      document.getElementById("cd-d").textContent = dias;
      document.getElementById("cd-d-l").textContent = dias === 1 ? "día" : "días";
      document.getElementById("cd-h").textContent = dosCifras(Math.floor((seg % 86400) / 3600));
      document.getElementById("cd-m").textContent = dosCifras(Math.floor((seg % 3600) / 60));
      document.getElementById("cd-s").textContent = dosCifras(seg % 60);
      return;
    }
    cuadricula.hidden = true;
    mensaje.hidden = false;
    const hoy = new Date();
    const mismoDia =
      hoy.getFullYear() === boda.getFullYear() &&
      hoy.getMonth() === boda.getMonth() &&
      hoy.getDate() === boda.getDate();
    rotulo.textContent = mismoDia ? "¡Es hoy!" : "¡Felicidades!";
    mensaje.textContent = mismoDia ? "Hoy es el gran día." : "Ya pasó el gran día. Que lo disfruten mucho.";
    clearInterval(reloj);
  }
  actualizar();
  reloj = setInterval(actualizar, 1000);
}

// --- Gráfica circular y barra de personas ---------------------------------

const NS = "http://www.w3.org/2000/svg";
const RADIO = 48;
const VUELTA = 2 * Math.PI * RADIO;

function anillo(color, largo, inicio) {
  const c = document.createElementNS(NS, "circle");
  c.setAttribute("cx", "60");
  c.setAttribute("cy", "60");
  c.setAttribute("r", String(RADIO));
  c.setAttribute("fill", "none");
  c.style.stroke = color;
  c.setAttribute("stroke-width", "14");
  c.setAttribute("transform", "rotate(-90 60 60)");
  c.setAttribute("stroke-dashoffset", String(-inicio));
  c.setAttribute("stroke-dasharray", `0 ${VUELTA}`);
  c.classList.add("donut-seg");
  // Se dibuja desde cero para que la gráfica "crezca" al abrir el panel.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => c.setAttribute("stroke-dasharray", `${largo} ${VUELTA - largo}`))
  );
  return c;
}

function dibujarResumen(guests, others) {
  const si = guests.filter((g) => g.status === "confirmed").length + others.filter((r) => r.attending === 1).length;
  const no = guests.filter((g) => g.status === "declined").length + others.filter((r) => r.attending !== 1).length;
  const faltan = guests.filter((g) => g.status === "pending").length;
  const total = si + no + faltan;

  document.getElementById("legend-yes").textContent = si;
  document.getElementById("legend-no").textContent = no;
  document.getElementById("legend-pending").textContent = faltan;
  document.getElementById("donut-pct").textContent = total ? Math.round(((si + no) / total) * 100) + "%" : "—";

  const svg = document.getElementById("donut");
  svg.replaceChildren();
  const fondo = document.createElementNS(NS, "circle");
  fondo.setAttribute("cx", "60");
  fondo.setAttribute("cy", "60");
  fondo.setAttribute("r", String(RADIO));
  fondo.setAttribute("fill", "none");
  fondo.style.stroke = "var(--suave)";
  fondo.setAttribute("stroke-width", "14");
  svg.appendChild(fondo);

  let inicio = 0;
  for (const [cantidad, color] of [[si, "var(--verde-grafica)"], [no, "var(--rojo-grafica)"], [faltan, "var(--gris-grafica)"]]) {
    if (!cantidad) continue;
    const largo = (cantidad / total) * VUELTA;
    svg.appendChild(anillo(color, largo, inicio));
    inicio += largo;
  }
  svg.setAttribute(
    "aria-label",
    total
      ? `${si} confirmaron, ${no} no vienen, ${faltan} sin responder`
      : "Todavía no hay invitados"
  );

  // Barra: personas confirmadas de los pases repartidos a la lista.
  const pases = guests.reduce((suma, g) => suma + g.passes, 0);
  const personas = guests
    .filter((g) => g.status === "confirmed")
    .reduce((suma, g) => suma + g.guests_count, 0);
  document.getElementById("bar-people").textContent = personas;
  document.getElementById("bar-text").textContent = pases
    ? `de ${pases} pases confirmados`
    : "personas confirmadas";
  const relleno = document.getElementById("bar-fill");
  relleno.style.width = "0%";
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      relleno.style.width = pases ? Math.min(100, (personas / pases) * 100) + "%" : "0%";
    })
  );
}

async function cargar() {
  const { ok, status, datos } = await pedir("/api/rsvps");
  if (status === 401) return;
  if (status === 404 && C) {
    window.location.href = "/admin";
    return;
  }
  if (!ok) {
    document.getElementById("hello").hidden = true;
    document.getElementById("title").textContent = "No pudimos cargar tus respuestas";
    return;
  }

  const { names, guests, others, role } = datos;
  invitados = guests;
  enlaceInvitacion = datos.invite_url;
  nombresPareja = names;
  idBoda = datos.invite_id;
  modoConfirmacion = datos.rsvp_mode || "typed";
  mesasListas = datos.seating_ready === true;
  mesas = datos.tables || [];
  familiasListas = datos.families_ready === true;
  familias = datos.families || [];

  // El mensaje de WhatsApp depende del modo de la boda, así que se prepara con el primer dato que llega.
  if (!whatsappListo) {
    whatsappListo = true;
    prepararWhatsApp();
  }
  document.getElementById("wa-link-note").hidden = !conLinkPersonal();

  document.getElementById("title").textContent = names;
  prepararCuentaRegresiva(datos.wedding_date);

  // El administrador ve un aviso para volver.
  const aviso = document.getElementById("admin-banner");
  aviso.hidden = role !== "admin";
  if (role === "admin") {
    const volver = document.createElement("a");
    volver.href = "/admin";
    volver.textContent = "← Todas las bodas";
    aviso.replaceChildren(volver, document.createTextNode(" · Estás administrando esta boda."));
  }

  // Resumen
  const confirmaron = guests.filter((g) => g.status === "confirmed");
  const sueltasQueVienen = others.filter((r) => r.attending === 1);
  document.getElementById("count-yes").textContent = confirmaron.length + sueltasQueVienen.length;
  document.getElementById("count-no").textContent =
    guests.filter((g) => g.status === "declined").length +
    others.filter((r) => r.attending !== 1).length;
  document.getElementById("count-pending").textContent =
    guests.filter((g) => g.status === "pending").length;
  document.getElementById("count-people").textContent =
    confirmaron.reduce((suma, g) => suma + g.guests_count, 0) +
    sueltasQueVienen.reduce((suma, r) => suma + r.guests_count, 0);

  dibujarResumen(guests, others);

  // Invitados de la lista
  document.getElementById("empty").hidden = guests.length !== 0;
  document.getElementById("filter").hidden = guests.length < 8;
  document.getElementById("download-box").hidden = guests.length === 0;
  document.getElementById("th-mesa").hidden = !mesasListas;
  document.getElementById("th-familia").hidden = !familiasListas;
  llenarFiltroDeFamilia();
  dibujarTabla();
  dibujarFamilias();
  dibujarMesas();
  llenarSelectoresDeMesa();
  llenarSelectoresDeFamilia();

  // Respuestas sueltas (no están en la lista)
  dibujarFilas(
    document.getElementById("others-rows"),
    others.map((r) => [
      r.guest_name,
      r.attending === 1 ? "Sí" : "No",
      r.attending === 1 ? r.guests_count : "—",
      r.message || "—",
    ])
  );
  document.getElementById("others-section").hidden = others.length === 0;
}

// --- Selectores de pases (1 a 10) -----------------------------------------

function llenarPases(select, elegido = 1) {
  select.replaceChildren();
  for (let n = 1; n <= 10; n++) {
    const opcion = new Option(String(n), String(n));
    opcion.selected = n === elegido;
    select.appendChild(opcion);
  }
}

// --- Agregar uno -----------------------------------------------------------

function mostrar(elemento, texto, tipo) {
  elemento.className = "feedback " + (tipo || "");
  elemento.textContent = texto;
}

// Se aceptan espacios, guiones y el +; el servidor se queda solo con los dígitos.
function limpiarCelular(e) {
  e.target.value = e.target.value.replace(/[^\d+\s()-]/g, "");
}
document.getElementById("add-phone").addEventListener("input", limpiarCelular);

document.getElementById("add-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const aviso = document.getElementById("add-feedback");
  const nombre = document.getElementById("add-name");
  const pases = document.getElementById("add-passes");
  const celular = document.getElementById("add-phone");
  const enviar = event.target.querySelector("button[type=submit]");

  enviar.disabled = true;
  mostrar(aviso, "Agregando…");
  const { ok, datos } = await pedir("/api/guests", "POST", {
    guests: [
      {
        line: 1,
        name: nombre.value,
        passes: pases.value,
        phone: celular.value,
        table: document.getElementById("add-table").value,
        family: familiasListas ? document.getElementById("add-family").value : "",
      },
    ],
  });
  enviar.disabled = false;

  if (!ok && datos.error) return mostrar(aviso, mensajeDe(datos), "bad");
  if (datos.failed && datos.failed.length > 0) {
    return mostrar(aviso, mensajeDe({ error: datos.failed[0].error }), "bad");
  }

  mostrar(aviso, `Se agregó ${nombre.value.trim()}.`, "ok");
  nombre.value = "";
  celular.value = "";
  llenarPases(pases, 1);
  nombre.focus();
  cargar();
});

// --- Agregar varios --------------------------------------------------------

// Cada línea: nombre, pases, celular y (opcional) mesa y familia. Separados por coma, punto y coma o tabulador
// (así se puede pegar desde una hoja de cálculo).
function leerLineas(texto) {
  const filas = [];
  texto.split(/\r?\n/).forEach((original, i) => {
    if (!original.trim()) return;
    const partes = original.split(/[\t;,]/).map((p) => p.trim());
    // Si pegaron la fila de títulos de una hoja ("Nombre, Pases, Celular"), se salta.
    if (filas.length === 0 && /^nombre/i.test(partes[0]) && Number.isNaN(Number(partes[1]))) return;
    filas.push({
      line: i + 1,
      original,
      name: partes[0],
      passes: partes[1] === undefined || partes[1] === "" ? 1 : partes[1],
      phone: partes[2] ?? "",
      table: partes[3] ?? "",
      family: partes[4] ?? "",
    });
  });
  return filas;
}

document.getElementById("bulk-add").addEventListener("click", async (event) => {
  const area = document.getElementById("bulk-text");
  const aviso = document.getElementById("bulk-feedback");
  const filas = leerLineas(area.value);
  if (filas.length === 0) return mostrar(aviso, "Escribe o pega al menos un invitado.", "bad");

  event.target.disabled = true;
  mostrar(aviso, "Agregando…");
  const { ok, datos } = await pedir(
    "/api/guests",
    "POST",
    { guests: filas.map(({ line, name, passes, phone, table, family }) => ({ line, name, passes, phone, table, family })) }
  );
  event.target.disabled = false;

  if (!ok && datos.error) return mostrar(aviso, mensajeDe(datos), "bad");

  const fallidos = datos.failed || [];
  const agregados = datos.added || 0;
  aviso.replaceChildren();
  aviso.className = "feedback " + (fallidos.length ? "bad" : "ok");

  const resumen = document.createElement("div");
  resumen.textContent =
    (agregados === 1 ? "Se agregó 1 invitado." : `Se agregaron ${agregados} invitados.`) +
    (fallidos.length
      ? ` ${fallidos.length === 1 ? "1 no se pudo agregar" : fallidos.length + " no se pudieron agregar"} y se quedó en el cuadro para que lo corrijas:`
      : "");
  aviso.appendChild(resumen);

  if (fallidos.length) {
    const lista = document.createElement("ul");
    lista.className = "problems";
    for (const f of fallidos) {
      const li = document.createElement("li");
      li.textContent = `Línea ${f.line}${f.name ? " (" + f.name + ")" : ""}: ${mensajeDe({ error: f.error })}`;
      lista.appendChild(li);
    }
    aviso.appendChild(lista);
  }

  // En el cuadro quedan solo las líneas que fallaron, para corregirlas y volver a enviar.
  const quedan = new Set(fallidos.map((f) => f.line));
  area.value = filas.filter((f) => quedan.has(f.line)).map((f) => f.original).join("\n");
  if (agregados > 0) cargar();
});

// --- Editar ----------------------------------------------------------------

const dialogo = document.getElementById("edit-dialog");
let editando = null;

function abrirEdicion(g) {
  editando = g;
  document.getElementById("edit-name").value = g.name;
  llenarPases(document.getElementById("edit-passes"), g.passes);
  document.getElementById("edit-phone").value = g.phone;
  document.getElementById("edit-table-label").hidden = !mesasListas;
  if (mesasListas) {
    llenarSelectorDeMesa(document.getElementById("edit-table"), "Sin mesa", nombreDeMesa(g.table_id));
  }
  document.getElementById("edit-family-label").hidden = !familiasListas;
  if (familiasListas) {
    llenarSelectorDeFamilia(document.getElementById("edit-family"), "Sin familia", nombreDeFamilia(g.family_id));
  }
  document.getElementById("edit-feedback").textContent = "";
  dialogo.showModal();
}

document.getElementById("edit-phone").addEventListener("input", limpiarCelular);
document.getElementById("edit-cancel").addEventListener("click", () => dialogo.close());

document.getElementById("edit-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!editando) return;
  const aviso = document.getElementById("edit-feedback");
  const guardar = event.target.querySelector("button[type=submit]");

  guardar.disabled = true;
  const cambios = {
    name: document.getElementById("edit-name").value,
    passes: document.getElementById("edit-passes").value,
    phone: document.getElementById("edit-phone").value,
  };
  // La mesa solo se manda si la sección de mesas está activa (así no se toca lo que no se ve).
  if (mesasListas) cambios.table = document.getElementById("edit-table").value;
  if (familiasListas) cambios.family = document.getElementById("edit-family").value;
  const { ok, datos } = await pedir(`/api/guests/${editando.id}`, "PUT", cambios);
  guardar.disabled = false;

  if (!ok) {
    aviso.textContent = mensajeDe(datos);
    return;
  }
  dialogo.close();
  cargar();
});

// --- Eliminar --------------------------------------------------------------

async function eliminar(g) {
  const seguro = await confirmar({
    titulo: `Eliminar a ${g.name}`,
    mensaje:
      g.status === "pending"
        ? "Se quita de la lista de invitados."
        : "Se quita de la lista y su respuesta también se borra. Esto no se puede deshacer.",
    confirmar: "Eliminar",
    peligro: true,
  });
  if (!seguro) return;

  const { ok, datos } = await pedir(`/api/guests/${g.id}`, "DELETE");
  if (!ok) {
    await avisar("No se pudo eliminar", mensajeDe(datos));
    return;
  }
  cargar();
}

// --- Familias --------------------------------------------------------------

function nombreDeFamilia(id) {
  const familia = familias.find((f) => f.id === id);
  return familia ? familia.name : "";
}

function miembrosDe(familia) {
  return invitados.filter((g) => g.family_id === familia.id);
}

// Llena un selector con "Sin familia" (o el texto que se pida) y las familias. El valor de cada opción es el NOMBRE de la familia.
function llenarSelectorDeFamilia(select, textoSinFamilia, elegida = "") {
  select.replaceChildren(new Option(textoSinFamilia, ""));
  for (const familia of familias) {
    const opcion = new Option(familia.name, familia.name);
    opcion.selected = familia.name === elegida;
    select.appendChild(opcion);
  }
}

function llenarSelectoresDeFamilia() {
  const agregar = document.getElementById("add-family");
  const elegida = agregar.value;
  document.getElementById("add-family-label").hidden = !familiasListas || familias.length === 0;
  llenarSelectorDeFamilia(agregar, "Sin familia", elegida);
}

// El filtro de la lista: todos, una familia, o los que no tienen familia. Conserva lo que estaba elegido.
function llenarFiltroDeFamilia() {
  const filtro = document.getElementById("family-filter");
  const elegido = filtro.value;
  filtro.hidden = !familiasListas || familias.length === 0;
  filtro.replaceChildren(new Option("Todas las familias", ""), new Option("Sin familia", "none"));
  for (const familia of familias) filtro.appendChild(new Option(familia.name, String(familia.id)));
  filtro.value = [...filtro.options].some((o) => o.value === elegido) ? elegido : "";
}

// Mete (familia) o saca (null) a un invitado de una familia.
async function ponerEnFamilia(g, idFamilia) {
  const { ok, datos } = await pedir("/api/family-members", "PUT", { guest_ids: [g.id], family_id: idFamilia });
  if (!ok) await avisar("No se pudo cambiar la familia", mensajeDe(datos));
  cargar();
}

// Sienta a toda la familia en una mesa (id) o la deja sin mesa (null). Si la mesa se pasaría de lugares, pregunta antes.
async function sentarFamilia(familia, idMesa) {
  const miembros = miembrosDe(familia);
  if (idMesa !== null) {
    const mesa = mesas.find((m) => m.id === idMesa);
    // Los que ya están en esa mesa no suman otra vez.
    const nuevos = miembros.filter((g) => g.table_id !== mesa.id).reduce((suma, g) => suma + lugaresQueOcupa(g), 0);
    const quedaria = ocupacionDe(mesa) + nuevos;
    if (mesa.capacity !== null && quedaria > mesa.capacity) {
      const seguro = await confirmar({
        titulo: `${mesa.name} se pasa de lugares`,
        mensaje: `Tiene ${plural(mesa.capacity, "lugar", "lugares")} y con ${familia.name} quedaría con ${quedaria}. ¿Sentarlos igual?`,
        confirmar: "Sentar igual",
      });
      if (!seguro) {
        dibujarFamilias(); // el selector vuelve a como estaba
        return;
      }
    }
  }
  const { ok, datos } = await pedir("/api/seat", "PUT", { family_id: familia.id, table_id: idMesa });
  if (!ok) await avisar("No se pudo sentar", mensajeDe(datos));
  cargar();
}

function dibujarFamilias() {
  const seccion = document.getElementById("families-section");
  seccion.hidden = !familiasListas;
  if (!familiasListas) return;

  const rejilla = document.getElementById("families-grid");
  rejilla.replaceChildren();
  const sinFamilia = invitados.filter((g) => g.family_id === null);

  for (const familia of familias) {
    const miembros = miembrosDe(familia);
    const tarjeta = document.createElement("article");
    tarjeta.className = "table-card family-card";

    const cabecera = document.createElement("header");
    const titulo = document.createElement("h3");
    titulo.textContent = familia.name;
    cabecera.appendChild(titulo);
    const total = document.createElement("span");
    total.className = "pill pending";
    total.textContent = plural(miembros.reduce((suma, g) => suma + lugaresQueOcupa(g), 0), "persona", "personas");
    cabecera.appendChild(total);
    tarjeta.appendChild(cabecera);

    if (miembros.length === 0) {
      const vacia = document.createElement("p");
      vacia.className = "muted";
      vacia.textContent = "Todavía no hay nadie en esta familia.";
      tarjeta.appendChild(vacia);
    } else {
      const lista = document.createElement("ul");
      lista.className = "seat-list";
      for (const g of miembros) {
        const li = document.createElement("li");
        const nombre = document.createElement("span");
        nombre.className = "seat-name";
        nombre.textContent = g.name;
        const detalle = document.createElement("span");
        detalle.className = "seat-people muted";
        detalle.textContent = (nombreDeMesa(g.table_id) || "Sin mesa") + " · " + ESTADOS[g.status];
        nombre.appendChild(detalle);
        li.appendChild(nombre);
        li.appendChild(boton("Quitar", "btn-ghost", () => ponerEnFamilia(g, null), `Quitar a ${g.name} de ${familia.name}`));
        lista.appendChild(li);
      }
      tarjeta.appendChild(lista);
    }

    // Agregar a alguien que todavía no tiene familia.
    if (sinFamilia.length > 0) {
      const agregar = document.createElement("select");
      agregar.className = "seat-move family-select";
      agregar.setAttribute("aria-label", "Agregar un invitado a " + familia.name);
      agregar.appendChild(new Option("Agregar a la familia…", ""));
      for (const g of sinFamilia) agregar.appendChild(new Option(g.name, String(g.id)));
      agregar.addEventListener("change", () => {
        const g = invitados.find((x) => String(x.id) === agregar.value);
        if (g) ponerEnFamilia(g, familia.id);
      });
      tarjeta.appendChild(agregar);
    }

    // Sentar a toda la familia de una vez (después cada uno se puede mover solo desde "Mesas").
    if (mesasListas && mesas.length > 0 && miembros.length > 0) {
      const sentar = document.createElement("select");
      sentar.className = "seat-move family-select";
      sentar.setAttribute("aria-label", "Sentar a toda " + familia.name);
      llenarSelectorDeMesa(sentar, "Sentar a toda la familia en…");
      sentar.addEventListener("change", () => {
        const destino = mesas.find((m) => m.name === sentar.value);
        if (destino) sentarFamilia(familia, destino.id);
      });
      tarjeta.appendChild(sentar);
    }

    const acciones = document.createElement("div");
    acciones.className = "table-actions";
    acciones.appendChild(boton("Editar", "btn-ghost", () => abrirEdicionFamilia(familia), "Editar " + familia.name));
    acciones.appendChild(boton("Eliminar", "btn-danger", () => eliminarFamilia(familia), "Eliminar " + familia.name));
    tarjeta.appendChild(acciones);

    rejilla.appendChild(tarjeta);
  }
}

// Crear una familia
document.getElementById("family-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const aviso = document.getElementById("family-feedback");
  const nombre = document.getElementById("family-name");
  const enviar = event.target.querySelector("button[type=submit]");

  enviar.disabled = true;
  const { ok, datos } = await pedir("/api/families", "POST", { name: nombre.value });
  enviar.disabled = false;

  if (!ok) return mostrar(aviso, mensajeDe(datos), "bad");
  mostrar(aviso, `Se creó ${nombre.value.trim()}.`, "ok");
  nombre.value = "";
  nombre.focus();
  cargar();
});

// Cambiar el nombre de una familia
const dialogoFamilia = document.getElementById("family-dialog");
let familiaEditando = null;

function abrirEdicionFamilia(familia) {
  familiaEditando = familia;
  document.getElementById("family-edit-name").value = familia.name;
  document.getElementById("family-edit-feedback").textContent = "";
  dialogoFamilia.showModal();
}

document.getElementById("family-edit-cancel").addEventListener("click", () => dialogoFamilia.close());

document.getElementById("family-edit-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!familiaEditando) return;
  const aviso = document.getElementById("family-edit-feedback");
  const guardarCambios = event.target.querySelector("button[type=submit]");

  guardarCambios.disabled = true;
  const { ok, datos } = await pedir(`/api/families/${familiaEditando.id}`, "PUT", {
    name: document.getElementById("family-edit-name").value,
  });
  guardarCambios.disabled = false;

  if (!ok) {
    aviso.textContent = mensajeDe(datos);
    return;
  }
  dialogoFamilia.close();
  cargar();
});

async function eliminarFamilia(familia) {
  const miembros = miembrosDe(familia).length;
  const seguro = await confirmar({
    titulo: `Eliminar ${familia.name}`,
    mensaje: miembros
      ? `Se borra la familia. ${plural(miembros, "invitado queda", "invitados quedan")} sin familia; no se borra a nadie de la lista ni se les cambia la mesa.`
      : "Se borra la familia.",
    confirmar: "Eliminar",
    peligro: true,
  });
  if (!seguro) return;

  const { ok, datos } = await pedir(`/api/families/${familia.id}`, "DELETE");
  if (!ok) {
    await avisar("No se pudo eliminar", mensajeDe(datos));
    return;
  }
  cargar();
}

// --- Mesas -----------------------------------------------------------------

function nombreDeMesa(id) {
  const mesa = mesas.find((m) => m.id === id);
  return mesa ? mesa.name : "";
}

// Cuántas personas ocupan lugar: las que confirmaron; de quien aún no responde, sus pases; quien no viene, ninguna.
function lugaresQueOcupa(g) {
  if (g.status === "confirmed") return g.guests_count;
  if (g.status === "declined") return 0;
  return g.passes;
}

function ocupacionDe(mesa) {
  return invitados
    .filter((g) => g.table_id === mesa.id)
    .reduce((suma, g) => suma + lugaresQueOcupa(g), 0);
}

function plural(n, uno, varios) {
  return `${n} ${n === 1 ? uno : varios}`;
}

// Llena un selector con "Sin mesa" (o el texto que se pida) y las mesas. El valor de cada opción es el NOMBRE de la mesa.
function llenarSelectorDeMesa(select, textoSinMesa, elegida = "") {
  select.replaceChildren(new Option(textoSinMesa, ""));
  for (const mesa of mesas) {
    const libres = mesa.capacity === null ? null : mesa.capacity - ocupacionDe(mesa);
    const detalle =
      libres === null ? "" : libres > 0 ? ` (${plural(libres, "lugar libre", "lugares libres")})` : " (llena)";
    const opcion = new Option(mesa.name + detalle, mesa.name);
    opcion.selected = mesa.name === elegida;
    select.appendChild(opcion);
  }
}

function llenarSelectoresDeMesa() {
  const agregar = document.getElementById("add-table");
  const elegida = agregar.value;
  document.getElementById("add-table-label").hidden = !mesasListas || mesas.length === 0;
  llenarSelectorDeMesa(agregar, "Sin mesa", elegida);
}

// Sienta a un invitado en una mesa (id) o lo deja sin mesa (null). Si la mesa se pasaría de lugares, pregunta antes.
async function sentar(g, idMesa) {
  if (idMesa !== null) {
    const mesa = mesas.find((m) => m.id === idMesa);
    const quedaria = ocupacionDe(mesa) + lugaresQueOcupa(g);
    if (mesa.capacity !== null && quedaria > mesa.capacity) {
      const seguro = await confirmar({
        titulo: `${mesa.name} se pasa de lugares`,
        mensaje: `Tiene ${plural(mesa.capacity, "lugar", "lugares")} y con ${g.name} quedaría con ${quedaria}. ¿Sentarlo igual?`,
        confirmar: "Sentar igual",
      });
      if (!seguro) {
        dibujarMesas(); // el selector vuelve a como estaba
        return;
      }
    }
  }
  const { ok, datos } = await pedir("/api/seat", "PUT", { guest_id: g.id, table_id: idMesa });
  if (!ok) {
    await avisar("No se pudo sentar", mensajeDe(datos));
  }
  cargar();
}

// Un invitado dentro de una mesa (o en "Sin mesa"): su nombre, cuántos lugares ocupa y un selector para moverlo.
function filaDeAsiento(g, mesaActual) {
  const li = document.createElement("li");

  const nombre = document.createElement("span");
  nombre.className = "seat-name";
  nombre.textContent = g.name;
  const lugares = document.createElement("span");
  lugares.className = "seat-people muted";
  lugares.textContent =
    g.status === "declined"
      ? "no viene"
      : g.status === "confirmed"
        ? plural(g.guests_count, "persona", "personas")
        : plural(g.passes, "pase", "pases") + " · sin responder";
  if (familiasListas && g.family_id !== null) lugares.textContent += " · " + nombreDeFamilia(g.family_id);
  nombre.appendChild(lugares);
  li.appendChild(nombre);

  const mover = document.createElement("select");
  mover.className = "seat-move";
  mover.setAttribute("aria-label", mesaActual ? "Mover a " + g.name : "Elegir mesa para " + g.name);
  llenarSelectorDeMesa(mover, mesaActual ? "Quitar de la mesa" : "Elegir mesa…", mesaActual ? mesaActual.name : "");
  // Una mesa no tiene sentido como destino de sí misma.
  if (mesaActual) {
    for (const opcion of [...mover.options]) if (opcion.value === mesaActual.name) opcion.textContent = mesaActual.name + " (aquí)";
  }
  mover.addEventListener("change", () => {
    const destino = mesas.find((m) => m.name === mover.value);
    if (mesaActual && destino && destino.id === mesaActual.id) return;
    sentar(g, destino ? destino.id : null);
  });
  li.appendChild(mover);
  return li;
}

function dibujarMesas() {
  const seccion = document.getElementById("tables-section");
  seccion.hidden = !mesasListas;
  if (!mesasListas) return;

  const rejilla = document.getElementById("tables-grid");
  rejilla.replaceChildren();

  for (const mesa of mesas) {
    const ocupados = ocupacionDe(mesa);
    const limite = mesa.capacity;
    const tarjeta = document.createElement("article");
    tarjeta.className = "table-card";

    const cabecera = document.createElement("header");
    const titulo = document.createElement("h3");
    titulo.textContent = mesa.name;
    cabecera.appendChild(titulo);

    const estado = document.createElement("span");
    estado.className = "pill";
    if (limite === null) {
      estado.classList.add("pending");
      estado.textContent = plural(ocupados, "persona", "personas");
    } else if (ocupados > limite) {
      estado.classList.add("declined");
      estado.textContent = `${ocupados} de ${limite} · se pasa por ${ocupados - limite}`;
      tarjeta.classList.add("over");
    } else if (ocupados === limite) {
      estado.classList.add("confirmed");
      estado.textContent = `${ocupados} de ${limite} · llena`;
      tarjeta.classList.add("full");
    } else {
      estado.classList.add("pending");
      estado.textContent = `${ocupados} de ${limite}`;
    }
    cabecera.appendChild(estado);
    tarjeta.appendChild(cabecera);

    if (limite !== null) {
      const barra = document.createElement("div");
      barra.className = "progress";
      barra.setAttribute("aria-hidden", "true");
      const relleno = document.createElement("div");
      relleno.className = "bar-fill";
      relleno.style.width = Math.min(100, (ocupados / limite) * 100) + "%";
      barra.appendChild(relleno);
      tarjeta.appendChild(barra);
    }

    const sentados = invitados.filter((g) => g.table_id === mesa.id);
    if (sentados.length === 0) {
      const vacia = document.createElement("p");
      vacia.className = "muted";
      vacia.textContent = "Nadie sentado todavía.";
      tarjeta.appendChild(vacia);
    } else {
      const lista = document.createElement("ul");
      lista.className = "seat-list";
      for (const g of sentados) lista.appendChild(filaDeAsiento(g, mesa));
      tarjeta.appendChild(lista);
    }

    const acciones = document.createElement("div");
    acciones.className = "table-actions";
    acciones.appendChild(boton("Editar", "btn-ghost", () => abrirEdicionMesa(mesa), "Editar " + mesa.name));
    acciones.appendChild(boton("Eliminar", "btn-danger", () => eliminarMesa(mesa), "Eliminar " + mesa.name));
    tarjeta.appendChild(acciones);

    rejilla.appendChild(tarjeta);
  }

  // Los que todavía no tienen mesa
  const sinMesa = invitados.filter((g) => g.table_id === null);
  const caja = document.getElementById("unseated");
  caja.hidden = mesas.length === 0 || sinMesa.length === 0;
  document.getElementById("unseated-count").textContent =
    "· " + plural(sinMesa.reduce((suma, g) => suma + lugaresQueOcupa(g), 0), "persona", "personas");
  const lista = document.getElementById("unseated-list");
  lista.replaceChildren();
  for (const g of sinMesa) lista.appendChild(filaDeAsiento(g, null));
}

// Crear una mesa
document.getElementById("table-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const aviso = document.getElementById("table-feedback");
  const nombre = document.getElementById("table-name");
  const lugares = document.getElementById("table-capacity");
  const enviar = event.target.querySelector("button[type=submit]");

  enviar.disabled = true;
  const { ok, datos } = await pedir("/api/tables", "POST", { name: nombre.value, capacity: lugares.value });
  enviar.disabled = false;

  if (!ok) return mostrar(aviso, mensajeDe(datos), "bad");
  mostrar(aviso, `Se creó ${nombre.value.trim()}.`, "ok");
  nombre.value = "";
  lugares.value = "";
  nombre.focus();
  cargar();
});

// Cambiar el nombre o los lugares de una mesa
const dialogoMesa = document.getElementById("table-dialog");
let mesaEditando = null;

function abrirEdicionMesa(mesa) {
  mesaEditando = mesa;
  document.getElementById("table-edit-name").value = mesa.name;
  document.getElementById("table-edit-capacity").value = mesa.capacity ?? "";
  document.getElementById("table-edit-feedback").textContent = "";
  dialogoMesa.showModal();
}

document.getElementById("table-edit-cancel").addEventListener("click", () => dialogoMesa.close());

document.getElementById("table-edit-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!mesaEditando) return;
  const aviso = document.getElementById("table-edit-feedback");
  const guardarCambios = event.target.querySelector("button[type=submit]");

  guardarCambios.disabled = true;
  const { ok, datos } = await pedir(`/api/tables/${mesaEditando.id}`, "PUT", {
    name: document.getElementById("table-edit-name").value,
    capacity: document.getElementById("table-edit-capacity").value,
  });
  guardarCambios.disabled = false;

  if (!ok) {
    aviso.textContent = mensajeDe(datos);
    return;
  }
  dialogoMesa.close();
  cargar();
});

async function eliminarMesa(mesa) {
  const sentados = invitados.filter((g) => g.table_id === mesa.id).length;
  const seguro = await confirmar({
    titulo: `Eliminar ${mesa.name}`,
    mensaje: sentados
      ? `Se borra la mesa. ${plural(sentados, "invitado queda", "invitados quedan")} sin mesa; no se borra a nadie de la lista.`
      : "Se borra la mesa.",
    confirmar: "Eliminar",
    peligro: true,
  });
  if (!seguro) return;

  const { ok, datos } = await pedir(`/api/tables/${mesa.id}`, "DELETE");
  if (!ok) {
    await avisar("No se pudo eliminar", mensajeDe(datos));
    return;
  }
  cargar();
}

// --- Resto -----------------------------------------------------------------

document.getElementById("filter").addEventListener("input", dibujarTabla);
document.getElementById("family-filter").addEventListener("change", dibujarTabla);

document.getElementById("logout").addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" });
  window.location.href = "/login";
});

llenarPases(document.getElementById("add-passes"), 1);
cargar();
