// Panel: cuenta regresiva, gráfica y números del resumen, y cargar() (pide todo al servidor y redibuja).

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
    actualizarPestanas(); // si lo recordado no está disponible, se ve Resumen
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
  planoListo = datos.layout_ready === true;
  planoExtrasListos = datos.extras_ready === true;
  planoExtras = datos.plan_extras || null;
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
  dibujarPlano();
  llenarSelectoresDeMesa();
  llenarSelectoresDeFamilia();
  actualizarPestanas();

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
