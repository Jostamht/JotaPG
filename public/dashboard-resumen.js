// Panel: cuenta regresiva, las cuatro tarjetas del resumen (con su gráfica circular), y cargar() (pide todo al servidor y redibuja).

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

// --- Tarjetas del resumen: tres gráficas circulares --------------------------

const NS = "http://www.w3.org/2000/svg";
const RADIO = 52;
const GROSOR = 9;
const VUELTA = 2 * Math.PI * RADIO;

function anillo(color, largo, inicio) {
  const c = document.createElementNS(NS, "circle");
  c.setAttribute("cx", "60");
  c.setAttribute("cy", "60");
  c.setAttribute("r", String(RADIO));
  c.setAttribute("fill", "none");
  c.style.stroke = color;
  c.setAttribute("stroke-width", String(GROSOR));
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

// Dibuja un anillo con sus partes ([cantidad, color]) sobre un círculo gris de fondo.
function dibujarAnillo(svg, partes, etiqueta) {
  svg.replaceChildren();
  const fondo = document.createElementNS(NS, "circle");
  fondo.setAttribute("cx", "60");
  fondo.setAttribute("cy", "60");
  fondo.setAttribute("r", String(RADIO));
  fondo.setAttribute("fill", "none");
  fondo.style.stroke = "var(--suave)";
  fondo.setAttribute("stroke-width", String(GROSOR));
  svg.appendChild(fondo);
  const total = partes.reduce((suma, [cantidad]) => suma + cantidad, 0);
  let inicio = 0;
  for (const [cantidad, color] of partes) {
    if (!cantidad) continue;
    const largo = (cantidad / total) * VUELTA;
    svg.appendChild(anillo(color, largo, inicio));
    inicio += largo;
  }
  svg.setAttribute("aria-label", etiqueta);
}

// Respuestas, en personas: al centro las que vienen «de N invitados». El anillo y las tres cifras reparten a todos los invitados:
// los que vienen, los de quien todavía no responde y los que no vienen (de quien dijo que no, o de quien confirmó con menos personas).
function dibujarResumen(guests, others) {
  const total = guests.reduce((suma, g) => suma + g.passes, 0);
  const sueltas = others.filter((r) => r.attending === 1).reduce((suma, r) => suma + r.guests_count, 0);
  const vienen =
    guests.filter((g) => g.status === "confirmed").reduce((suma, g) => suma + g.guests_count, 0) + sueltas;
  const esperan = guests.filter((g) => g.status === "pending").reduce((suma, g) => suma + g.passes, 0);
  const noVienen = Math.max(0, total + sueltas - vienen - esperan);

  document.getElementById("count-people").textContent = vienen;
  document.getElementById("bar-text").textContent = total ? `de ${plural(total, "invitado", "invitados")}` : "invitados";
  document.getElementById("count-yes").textContent = vienen;
  document.getElementById("count-pending").textContent = esperan;
  document.getElementById("count-no").textContent = noVienen;
  dibujarAnillo(
    document.getElementById("donut"),
    [[vienen, "var(--verde-grafica)"], [esperan, "var(--ambar-grafica)"], [noVienen, "var(--rojo-grafica)"]],
    total || vienen
      ? `${plural(vienen, "invitado viene", "invitados vienen")}, ${plural(esperan, "sin responder", "sin responder")}, ${plural(noVienen, "no viene", "no vienen")}`
      : "Todavía no hay invitados"
  );
}

// Invitaciones (una por invitado de la lista): confirmaron, no vienen, y de las que no tienen respuesta, las que ya se mandaron por
// WhatsApp desde el panel (esperando) y las que no (por enviar). Se vuelve a dibujar al tocar un botón de WhatsApp.
function dibujarInvitaciones() {
  const mandadas = enviados();
  const cuenta = { porEnviar: 0, si: 0, esperando: 0, no: 0 };
  for (const g of invitados) {
    if (g.status === "confirmed") cuenta.si++;
    else if (g.status === "declined") cuenta.no++;
    else if (mandadas.has(g.id)) cuenta.esperando++;
    else cuenta.porEnviar++;
  }
  document.getElementById("inv-total").textContent = invitados.length;
  document.getElementById("inv-nota").hidden = whatsappEnBase; // con la migración 015 cuenta lo enviado desde cualquier aparato
  document.getElementById("inv-por-enviar").textContent = cuenta.porEnviar;
  document.getElementById("inv-si").textContent = cuenta.si;
  document.getElementById("inv-esperando").textContent = cuenta.esperando;
  document.getElementById("inv-no").textContent = cuenta.no;
  dibujarAnillo(
    document.getElementById("invitaciones-donut"),
    [
      [cuenta.porEnviar, "var(--gris-grafica)"],
      [cuenta.si, "var(--verde-grafica)"],
      [cuenta.esperando, "var(--ambar-grafica)"],
      [cuenta.no, "var(--rojo-grafica)"],
    ],
    invitados.length
      ? `${cuenta.porEnviar} por enviar, ${plural(cuenta.si, "confirmó", "confirmaron")}, ${cuenta.esperando} esperando respuesta, ${plural(cuenta.no, "no viene", "no vienen")}`
      : "Todavía no hay invitados"
  );
}

// Tipos de invitados (Familia, Pareja, Soltero): se cuentan los invitados de la lista (cada uno es una invitación). Solo si la migración 013 ya se corrió.
const CLASE_TIPO = { family: "familia", couple: "pareja", single: "soltero" };

function dibujarHogares() {
  const caja = document.getElementById("hogares");
  caja.hidden = !hogaresListos;
  if (!hogaresListos) return;

  const cuenta = { family: 0, couple: 0, single: 0 };
  for (const g of invitados) if (g.household in cuenta) cuenta[g.household]++;
  const marcados = cuenta.family + cuenta.couple + cuenta.single;
  for (const tipo of Object.keys(cuenta)) document.getElementById("hogar-" + CLASE_TIPO[tipo]).textContent = cuenta[tipo];
  document.getElementById("hogares-total").textContent = invitados.length;

  const sin = invitados.length - marcados;
  // Los que no tienen tipo quedan como el fondo gris del anillo.
  dibujarAnillo(
    document.getElementById("hogares-donut"),
    [
      [cuenta.family, "var(--hogar-familia)"],
      [cuenta.couple, "var(--hogar-pareja)"],
      [cuenta.single, "var(--hogar-soltero)"],
      [sin, "var(--suave)"],
    ],
    marcados
      ? `${plural(cuenta.family, "familia", "familias")}, ${plural(cuenta.couple, "pareja", "parejas")}, ${plural(cuenta.single, "soltero", "solteros")}`
      : "Todavía no hay invitados con tipo"
  );

  const nota = document.getElementById("hogares-sin");
  nota.hidden = invitados.length === 0 || sin === 0;
  nota.textContent = marcados === 0
    ? "Marca a cada invitado como Familia, Pareja o Soltero."
    : plural(sin, "invitado sin tipo", "invitados sin tipo");
}

// Personas por edad: se cuentan todos los invitados (los de quienes ya respondieron y los que no); lo que no se marca como niño o bebé es adulto.
function dibujarEdades() {
  const caja = document.getElementById("edades");
  caja.hidden = !edadesListas;
  if (!edadesListas) return;

  let ninos = 0;
  let bebes = 0;
  let pases = 0;
  for (const g of invitados) {
    pases += g.passes;
    ninos += g.children || 0;
    bebes += g.infants || 0;
  }
  const adultos = Math.max(0, pases - ninos - bebes);
  document.getElementById("edad-adulto").textContent = adultos;
  document.getElementById("edad-nino").textContent = ninos;
  document.getElementById("edad-bebe").textContent = bebes;
  document.getElementById("edades-total").textContent = pases;

  dibujarAnillo(
    document.getElementById("edades-donut"),
    [[adultos, "var(--edad-adulto)"], [ninos, "var(--edad-nino)"], [bebes, "var(--edad-bebe)"]],
    pases
      ? `${plural(adultos, "adulto", "adultos")}, ${plural(ninos, "niño", "niños")}, ${plural(bebes, "bebé", "bebés")}`
      : "Todavía no hay invitados"
  );
  document.getElementById("edades-nota").textContent =
    pases && ninos + bebes === 0 ? "Marca niños y bebés al agregar o editar un invitado." : "";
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
    actualizarPestanas(); // si lo recordado no está disponible, se ve Inicio
    return;
  }

  const { names, guests, others, role } = datos;
  invitados = guests;
  enlaceInvitacion = datos.invite_url;
  nombresPareja = names;
  idBoda = datos.invite_id;
  // Paquete Clásico: panel simple. Sin mesas, familias ni plano (como si no existieran) y, con la clase
  // panel-simple, style.css esconde las tarjetas de edades y tipos, las ideas, el Excel, el recordatorio y la barra de pestañas.
  panelSimple = datos.package === "clasico";
  document.body.classList.toggle("panel-simple", panelSimple);
  mesasListas = !panelSimple && datos.seating_ready === true;
  mesas = datos.tables || [];
  mesaNoviosLista = mesasListas && datos.head_ready === true;
  hogaresListos = datos.households_ready === true;
  edadesListas = datos.ages_ready === true;
  planoListo = !panelSimple && datos.layout_ready === true;
  planoExtrasListos = datos.extras_ready === true;
  planoExtras = datos.plan_extras || null;
  familiasListas = !panelSimple && datos.families_ready === true;
  familias = datos.families || [];
  whatsappEnBase = datos.whatsapp_ready === true;
  libro = datos.book || null; // libro de recuerdos (null = la boda no lo tiene o falta la migración 018)

  // El mensaje de WhatsApp se prepara con el primer dato que llega.
  if (!whatsappListo) {
    whatsappListo = true;
    prepararWhatsApp();
  }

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

  // Resumen: las cuatro tarjetas
  sincronizarEnviados(); // sube lo marcado solo en este navegador (no espera: la lista ya lo muestra)
  dibujarResumen(guests, others);
  dibujarInvitaciones();
  dibujarHogares();
  dibujarEdades();
  dibujarIdeas();

  // Invitados de la lista
  document.getElementById("empty").hidden = guests.length !== 0;
  document.getElementById("filter").hidden = guests.length < 8;
  document.getElementById("download-box").hidden = guests.length === 0;
  document.getElementById("th-mesa").hidden = !mesasListas;
  document.getElementById("th-tipo").hidden = !hogaresListos;
  prepararTipoDeInvitado();
  prepararEdadesDeInvitado();
  document.getElementById("th-familia").hidden = !familiasListas;
  llenarFiltrosDeLista();
  dibujarTabla();
  pintarVistas(); // la vista previa de los mensajes usa al primer invitado de la lista
  dibujarFamilias();
  dibujarRecuerdos();
  dibujarMesas();
  dibujarPlano();
  dibujarQrMesa(datos.table_finder_path, datos.wedding_date);
  llenarSelectoresDeMesa();
  llenarSelectoresDeFamilia();
  prepararMesaYFamiliaNuevas();
  dibujarInicio();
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
