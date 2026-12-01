// Panel: plano del salón (un borrador). Cada mesa es un círculo de su color que se arrastra; también se arrastran el escenario
// (música y banda) y la mesa de los novios. Las posiciones se guardan en el servidor.
// Son porcentajes del plano (0 a 100), así se ve parecido en el celular, en la computadora y en la hoja impresa.

let planoElegida = null; // id de la mesa que se tocó (abajo se ve quién está sentado)
let planoPosiciones = {}; // id de mesa (y "stage", "head") -> { x, y } tal como se ve ahora
let planoTemporizador = null;
let planoReglaCarta = null; // la regla @page que se agrega solo mientras se imprime

// Dónde quedan de fábrica el escenario ("stage") y la mesa de los novios ("head"), arriba del plano.
const PLANO_EXTRAS_DE_FABRICA = { stage: { x: 50, y: 9 }, head: { x: 50, y: 26 } };
const PLANO_EXTRAS_ALTERNATIVAS = {
  stage: [[50, 9], [18, 9], [82, 9], [50, 91], [18, 91], [82, 91]],
  head: [[50, 26], [50, 50], [22, 50], [78, 50], [50, 74], [22, 74], [78, 74]],
};

function limitar(n, minimo, maximo) {
  return Math.min(maximo, Math.max(minimo, n));
}

function hayChoque(posiciones, candidato, toleranciaX, toleranciaY) {
  return Object.values(posiciones).some((p) => Math.abs(p.x - candidato.x) < toleranciaX && Math.abs(p.y - candidato.y) < toleranciaY);
}

// Mesas en filas ordenadas (también sirve de punto de partida cuando todavía no se movió nada).
// Con el escenario y los novios arriba, las filas empiezan más abajo.
function posicionesEnFilas() {
  const n = mesas.length;
  const arriba = planoExtrasListos ? 40 : 0;
  const alto = 100 - arriba;
  const columnas = Math.max(1, Math.min(6, Math.ceil(Math.sqrt(n * 1.6))));
  const filas = Math.ceil(n / columnas);
  const posiciones = {};
  mesas.forEach((mesa, i) => {
    posiciones[mesa.id] = {
      x: Math.round(((i % columnas) + 0.5) * (1000 / columnas)) / 10,
      y: Math.round((arriba + (Math.floor(i / columnas) + 0.5) * (alto / filas)) * 10) / 10,
    };
  });
  return posiciones;
}

// Las posiciones guardadas; a lo que todavía no tiene lugar (mesas recién creadas, escenario y novios sin mover) se le busca uno libre.
function posicionesDelPlano() {
  const posiciones = {};
  const sinUbicar = [];
  for (const mesa of mesas) {
    if (typeof mesa.pos_x === "number" && typeof mesa.pos_y === "number") posiciones[mesa.id] = { x: mesa.pos_x, y: mesa.pos_y };
    else sinUbicar.push(mesa);
  }

  // Todavía no se movió ninguna mesa: filas ordenadas, y el escenario y los novios arriba.
  if (sinUbicar.length === mesas.length) {
    Object.assign(posiciones, posicionesEnFilas());
    if (planoExtrasListos) {
      posiciones.stage = { ...(planoExtras ? planoExtras.stage : PLANO_EXTRAS_DE_FABRICA.stage) };
      posiciones.head = { ...(planoExtras ? planoExtras.head : PLANO_EXTRAS_DE_FABRICA.head) };
    }
    return posiciones;
  }

  if (planoExtrasListos) {
    for (const clave of ["stage", "head"]) {
      if (planoExtras) {
        posiciones[clave] = { ...planoExtras[clave] };
        continue;
      }
      const libre = PLANO_EXTRAS_ALTERNATIVAS[clave].map(([x, y]) => ({ x, y })).find((c) => !hayChoque(posiciones, c, 18, 14));
      posiciones[clave] = libre || { ...PLANO_EXTRAS_DE_FABRICA[clave] };
    }
  }

  let intento = 0;
  for (const mesa of sinUbicar) {
    let lugar = null;
    for (; intento < 60 && !lugar; intento++) {
      const candidato = { x: 9 + (intento % 6) * 16.4, y: 13 + Math.floor(intento / 6) * 18 };
      if (!hayChoque(posiciones, candidato, 14, 17)) lugar = candidato;
    }
    posiciones[mesa.id] = lugar || { x: 50, y: 50 };
  }
  return posiciones;
}

function colocarEnPlano(elemento, p) {
  elemento.style.left = p.x + "%";
  elemento.style.top = p.y + "%";
}

function recordarPosicion(id, p) {
  planoPosiciones[id] = p;
  const mesa = mesas.find((m) => m.id === id);
  if (mesa) {
    mesa.pos_x = Math.round(p.x * 10) / 10;
    mesa.pos_y = Math.round(p.y * 10) / 10;
  }
}

function extrasParaGuardar() {
  const redondo = (p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
  return { stage: redondo(planoPosiciones.stage), head: redondo(planoPosiciones.head) };
}

async function guardarPlano() {
  const aviso = document.getElementById("plan-feedback");
  const positions = mesas.map((m) => ({
    id: m.id,
    x: Math.round(planoPosiciones[m.id].x * 10) / 10,
    y: Math.round(planoPosiciones[m.id].y * 10) / 10,
  }));
  const cuerpo = { positions };
  if (planoExtrasListos) cuerpo.extras = extrasParaGuardar();
  const { ok, datos } = await pedir("/api/table-layout", "PUT", cuerpo);
  if (!ok) return mostrar(aviso, mensajeDe(datos), "bad");
  // Lo que se guardó queda también en memoria, para que un redibujo no mueva nada.
  for (const m of mesas) recordarPosicion(m.id, planoPosiciones[m.id]);
  if (planoExtrasListos) planoExtras = extrasParaGuardar();
  mostrar(aviso, "Plano guardado.", "ok");
}

function elegirMesaDelPlano(id) {
  planoElegida = planoElegida === id ? null : id;
  for (const el of document.querySelectorAll("#plan-floor .plan-mesa")) {
    el.classList.toggle("elegida", Number(el.dataset.id) === planoElegida);
  }
  dibujarDetalleDelPlano();
}

function dibujarDetalleDelPlano() {
  const caja = document.getElementById("plan-detail");
  const mesa = mesas.find((m) => m.id === planoElegida);
  caja.hidden = !mesa;
  if (!mesa) return;

  const ocupados = ocupacionDe(mesa);
  caja.className = "plan-detail " + claseDeColorMesa(mesa.id);
  caja.replaceChildren();

  const titulo = document.createElement("h4");
  titulo.textContent = mesa.name + " · " + (mesa.capacity === null ? plural(ocupados, "persona", "personas") : `${ocupados} de ${mesa.capacity}`);
  caja.appendChild(titulo);

  const sentados = invitados.filter((g) => g.table_id === mesa.id);
  if (sentados.length === 0) {
    const vacia = document.createElement("p");
    vacia.className = "muted";
    vacia.textContent = "Nadie sentado todavía.";
    caja.appendChild(vacia);
    return;
  }
  const lista = document.createElement("ul");
  lista.className = "seat-list";
  for (const g of sentados) {
    const li = document.createElement("li");
    const punto = document.createElement("i");
    punto.className = "seat-dot " + g.status;
    punto.setAttribute("aria-hidden", "true");
    li.appendChild(punto);
    const nombre = document.createElement("span");
    nombre.className = "seat-name";
    nombre.textContent = g.name;
    const detalle = document.createElement("span");
    detalle.className = "seat-people muted";
    detalle.textContent = ESTADOS[g.status] + (g.status === "declined" ? "" : " · " + plural(lugaresQueOcupa(g), "lugar", "lugares"));
    nombre.appendChild(detalle);
    li.appendChild(nombre);
    lista.appendChild(li);
  }
  caja.appendChild(lista);
}

// Arrastrar con el dedo o el mouse; las flechas del teclado lo mueven de a poco (con Mayús, más).
// clave: el id de la mesa, o "stage" / "head". alTocar: qué hacer si solo se toca (sin arrastrar).
function activarMovimiento(elemento, clave, alTocar) {
  const suelo = document.getElementById("plan-floor");
  let agarre = null;

  // El centro no llega al borde: se deja la mitad del tamaño del elemento (en % del plano).
  function margenes(caja) {
    return { x: (elemento.offsetWidth / 2 / caja.width) * 100 + 1, y: (elemento.offsetHeight / 2 / caja.height) * 100 + 1 };
  }

  elemento.addEventListener("pointerdown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const caja = suelo.getBoundingClientRect();
    const p = planoPosiciones[clave];
    agarre = {
      x: e.clientX,
      y: e.clientY,
      // dónde del elemento se agarró, para que no salte al centro del dedo
      dx: e.clientX - (caja.left + (p.x / 100) * caja.width),
      dy: e.clientY - (caja.top + (p.y / 100) * caja.height),
      moviendo: false,
    };
    elemento.setPointerCapture(e.pointerId);
  });

  elemento.addEventListener("pointermove", (e) => {
    if (!agarre) return;
    if (!agarre.moviendo && Math.hypot(e.clientX - agarre.x, e.clientY - agarre.y) < 5) return;
    agarre.moviendo = true;
    elemento.classList.add("arrastrando");
    const caja = suelo.getBoundingClientRect();
    const m = margenes(caja);
    const p = {
      x: limitar(((e.clientX - agarre.dx - caja.left) / caja.width) * 100, m.x, 100 - m.x),
      y: limitar(((e.clientY - agarre.dy - caja.top) / caja.height) * 100, m.y, 100 - m.y),
    };
    planoPosiciones[clave] = p;
    colocarEnPlano(elemento, p);
  });

  elemento.addEventListener("pointerup", () => {
    if (!agarre) return;
    const movio = agarre.moviendo;
    agarre = null;
    elemento.classList.remove("arrastrando");
    if (movio) guardarPlano();
    else if (alTocar) alTocar();
  });

  elemento.addEventListener("pointercancel", () => {
    agarre = null;
    elemento.classList.remove("arrastrando");
    dibujarPlano(); // vuelve a donde estaba
  });

  elemento.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && alTocar) {
      e.preventDefault();
      return alTocar();
    }
    const paso = e.shiftKey ? 8 : 2;
    const mueve = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[e.key];
    if (!mueve) return;
    e.preventDefault();
    const m = margenes(suelo.getBoundingClientRect());
    const p = planoPosiciones[clave];
    const nueva = { x: limitar(p.x + mueve[0], m.x, 100 - m.x), y: limitar(p.y + mueve[1], m.y, 100 - m.y) };
    planoPosiciones[clave] = nueva;
    colocarEnPlano(elemento, nueva);
    // Varias flechas seguidas se guardan juntas.
    clearTimeout(planoTemporizador);
    planoTemporizador = setTimeout(guardarPlano, 500);
  });
}

function crearMesaDelPlano(mesa, interactiva) {
  const ocupados = ocupacionDe(mesa);
  const sePasa = mesa.capacity !== null && ocupados > mesa.capacity;
  const cuenta = mesa.capacity === null ? String(ocupados) : `${ocupados}/${mesa.capacity}`;

  const elemento = document.createElement("div");
  elemento.className = "plan-mesa " + claseDeColorMesa(mesa.id) + (sePasa ? " over" : "") + (interactiva && mesa.id === planoElegida ? " elegida" : "");
  elemento.dataset.id = String(mesa.id);

  const nombre = document.createElement("span");
  nombre.className = "plan-nombre";
  nombre.textContent = mesa.name;
  const numero = document.createElement("span");
  numero.className = "plan-cuenta";
  numero.textContent = cuenta;
  elemento.append(nombre, numero);

  colocarEnPlano(elemento, planoPosiciones[mesa.id]);
  if (interactiva) {
    elemento.tabIndex = 0;
    elemento.setAttribute("role", "button");
    elemento.title = `${mesa.name}: ${cuenta}`;
    elemento.setAttribute("aria-label", `${mesa.name}, ${cuenta}${sePasa ? ", se pasa de sus lugares" : ""}. Arrástrala o usa las flechas para moverla; Enter para ver quién está sentado.`);
    activarMovimiento(elemento, mesa.id, () => elegirMesaDelPlano(mesa.id));
  }
  return elemento;
}

// El escenario de la música y la banda ("stage") o la mesa de los novios ("head").
function crearExtraDelPlano(clave, interactivo) {
  const escenario = clave === "stage";
  const elemento = document.createElement("div");
  elemento.className = "plan-extra " + (escenario ? "plan-escenario" : "plan-novios");
  elemento.dataset.extra = clave;

  const nombre = document.createElement("span");
  nombre.className = "plan-nombre";
  nombre.textContent = escenario ? "Escenario" : "Novios";
  const detalle = document.createElement("span");
  detalle.className = "plan-cuenta";
  detalle.textContent = escenario ? "Música y banda" : nombresPareja;
  elemento.append(nombre, detalle);

  colocarEnPlano(elemento, planoPosiciones[clave]);
  if (interactivo) {
    elemento.tabIndex = 0;
    elemento.setAttribute("role", "button");
    elemento.setAttribute(
      "aria-label",
      (escenario ? "Escenario de la música y la banda" : "Mesa de los novios, " + nombresPareja) + ". Arrástralo o usa las flechas para moverlo."
    );
    activarMovimiento(elemento, clave, null);
  }
  return elemento;
}

// Dibuja todo el plano dentro de "suelo": en pantalla (interactivo) o para la hoja impresa (sin eventos).
function rellenarPlano(suelo, interactivo) {
  suelo.replaceChildren();
  if (planoExtrasListos) {
    suelo.appendChild(crearExtraDelPlano("stage", interactivo));
    suelo.appendChild(crearExtraDelPlano("head", interactivo));
  }
  for (const mesa of mesas) suelo.appendChild(crearMesaDelPlano(mesa, interactivo));
}

function dibujarPlano() {
  const caja = document.getElementById("plan-box");
  caja.hidden = !(mesasListas && planoListo && mesas.length > 0);
  if (caja.hidden) return;

  planoPosiciones = posicionesDelPlano();
  if (!mesas.some((m) => m.id === planoElegida)) planoElegida = null;

  rellenarPlano(document.getElementById("plan-floor"), true);
  dibujarDetalleDelPlano();
}

// --- Imprimir o guardar como PDF (hoja carta, horizontal) ---------------------------------------
// Se arma una hoja aparte solo para imprimir (el resto de la página se esconde con las reglas de impresión de style.css).

function terminarImpresion() {
  for (const hoja of document.querySelectorAll(".plan-print")) hoja.remove();
  document.documentElement.classList.remove("imprimir-plano");
  if (planoReglaCarta) {
    try {
      const hoja = planoReglaCarta.parentStyleSheet;
      const i = [...hoja.cssRules].indexOf(planoReglaCarta);
      if (i >= 0) hoja.deleteRule(i);
    } catch {}
    planoReglaCarta = null;
  }
}

function prepararImpresion() {
  terminarImpresion();

  const hoja = document.createElement("section");
  hoja.className = "plan-print";
  const titulo = document.createElement("h1");
  titulo.textContent = "Plano del salón · " + nombresPareja;
  const subtitulo = document.createElement("p");
  subtitulo.textContent = plural(mesas.length, "mesa", "mesas") + " · borrador";
  const suelo = document.createElement("div");
  suelo.className = "plan-floor";
  rellenarPlano(suelo, false);
  hoja.append(titulo, subtitulo, suelo);
  document.body.appendChild(hoja);
  document.documentElement.classList.add("imprimir-plano");

  // Hoja carta (8.5 x 11 pulgadas) acostada. La regla se agrega solo ahora para no cambiar cómo se imprime el resto del sitio.
  try {
    const estilos = [...document.styleSheets].find((h) => h.href && /style\.css/.test(h.href));
    if (estilos) {
      estilos.insertRule("@page { size: letter landscape; margin: 0.5in; }", estilos.cssRules.length);
      planoReglaCarta = estilos.cssRules[estilos.cssRules.length - 1];
    }
  } catch {}
}

function imprimirPlano() {
  prepararImpresion();
  window.addEventListener("afterprint", terminarImpresion, { once: true });
  window.print();
}

document.getElementById("plan-print-btn").addEventListener("click", imprimirPlano);

document.getElementById("plan-reset").addEventListener("click", async () => {
  const yaUbicadas = mesas.some((m) => typeof m.pos_x === "number") || planoExtras !== null;
  if (yaUbicadas) {
    const seguro = await confirmar({
      titulo: "Acomodar en filas",
      mensaje: "Las mesas vuelven a quedar en filas ordenadas, y el escenario y la mesa de los novios vuelven arriba. Se pierde el orden que armaste en el plano.",
      confirmar: "Acomodar",
    });
    if (!seguro) return;
  }
  for (const [id, p] of Object.entries(posicionesEnFilas())) recordarPosicion(Number(id), p);
  if (planoExtrasListos) planoExtras = { stage: { ...PLANO_EXTRAS_DE_FABRICA.stage }, head: { ...PLANO_EXTRAS_DE_FABRICA.head } };
  dibujarPlano();
  guardarPlano();
});
