// Panel: plano del salón (un borrador). Cada mesa es un círculo de su color que se arrastra; la posición se guarda en el servidor.
// Las posiciones son porcentajes del plano (0 a 100), así se ve parecido en el celular y en la computadora.

let planoElegida = null; // id de la mesa que se tocó (abajo se ve quién está sentado)
let planoPosiciones = {}; // id de mesa -> { x, y } tal como se ve ahora
let planoTemporizador = null;

const PLANO_MARGEN_X = 7; // el centro de una mesa no llega al borde del plano
const PLANO_MARGEN_Y = 9;

function limitar(n, minimo, maximo) {
  return Math.min(maximo, Math.max(minimo, n));
}

// Mesas en filas ordenadas (también sirve de punto de partida cuando todavía no se movió nada).
function posicionesEnFilas() {
  const n = mesas.length;
  const columnas = Math.max(1, Math.min(6, Math.ceil(Math.sqrt(n * 1.6))));
  const filas = Math.ceil(n / columnas);
  const posiciones = {};
  mesas.forEach((mesa, i) => {
    posiciones[mesa.id] = {
      x: Math.round(((i % columnas) + 0.5) * (1000 / columnas)) / 10,
      y: Math.round((Math.floor(i / columnas) + 0.5) * (1000 / filas)) / 10,
    };
  });
  return posiciones;
}

// Las posiciones guardadas; a las mesas que todavía no tienen (recién creadas) se les busca un lugar libre.
function posicionesDelPlano() {
  const posiciones = {};
  const sinUbicar = [];
  for (const mesa of mesas) {
    if (typeof mesa.pos_x === "number" && typeof mesa.pos_y === "number") posiciones[mesa.id] = { x: mesa.pos_x, y: mesa.pos_y };
    else sinUbicar.push(mesa);
  }
  if (sinUbicar.length === mesas.length) return posicionesEnFilas();

  let intento = 0;
  for (const mesa of sinUbicar) {
    let lugar = null;
    for (; intento < 60 && !lugar; intento++) {
      const candidato = { x: 9 + (intento % 6) * 16.4, y: 13 + Math.floor(intento / 6) * 18 };
      const ocupado = Object.values(posiciones).some((p) => Math.abs(p.x - candidato.x) < 14 && Math.abs(p.y - candidato.y) < 17);
      if (!ocupado) lugar = candidato;
    }
    posiciones[mesa.id] = lugar || { x: 50, y: 50 };
  }
  return posiciones;
}

function colocarMesaEnPlano(elemento, p) {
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

async function guardarPlano() {
  const aviso = document.getElementById("plan-feedback");
  const positions = mesas.map((m) => ({
    id: m.id,
    x: Math.round(planoPosiciones[m.id].x * 10) / 10,
    y: Math.round(planoPosiciones[m.id].y * 10) / 10,
  }));
  const { ok, datos } = await pedir("/api/table-layout", "PUT", { positions });
  if (!ok) return mostrar(aviso, mensajeDe(datos), "bad");
  // Lo que se guardó queda también en memoria, para que un redibujo no mueva las mesas.
  for (const m of mesas) recordarPosicion(m.id, planoPosiciones[m.id]);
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

// Arrastrar con el dedo o el mouse; las flechas del teclado la mueven de a poco (con Mayús, más).
function activarMovimientoDeMesa(elemento, mesa) {
  const suelo = document.getElementById("plan-floor");
  let agarre = null;

  elemento.addEventListener("pointerdown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const caja = suelo.getBoundingClientRect();
    const p = planoPosiciones[mesa.id];
    agarre = {
      x: e.clientX,
      y: e.clientY,
      // dónde de la mesa se agarró, para que no salte al centro del dedo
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
    const p = {
      x: limitar(((e.clientX - agarre.dx - caja.left) / caja.width) * 100, PLANO_MARGEN_X, 100 - PLANO_MARGEN_X),
      y: limitar(((e.clientY - agarre.dy - caja.top) / caja.height) * 100, PLANO_MARGEN_Y, 100 - PLANO_MARGEN_Y),
    };
    planoPosiciones[mesa.id] = p;
    colocarMesaEnPlano(elemento, p);
  });

  elemento.addEventListener("pointerup", () => {
    if (!agarre) return;
    const movio = agarre.moviendo;
    agarre = null;
    elemento.classList.remove("arrastrando");
    if (movio) guardarPlano();
    else elegirMesaDelPlano(mesa.id);
  });

  elemento.addEventListener("pointercancel", () => {
    agarre = null;
    elemento.classList.remove("arrastrando");
    dibujarPlano(); // vuelve a donde estaba
  });

  elemento.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      return elegirMesaDelPlano(mesa.id);
    }
    const paso = e.shiftKey ? 8 : 2;
    const mueve = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[e.key];
    if (!mueve) return;
    e.preventDefault();
    const p = planoPosiciones[mesa.id];
    const nueva = {
      x: limitar(p.x + mueve[0], PLANO_MARGEN_X, 100 - PLANO_MARGEN_X),
      y: limitar(p.y + mueve[1], PLANO_MARGEN_Y, 100 - PLANO_MARGEN_Y),
    };
    planoPosiciones[mesa.id] = nueva;
    colocarMesaEnPlano(elemento, nueva);
    // Varias flechas seguidas se guardan juntas.
    clearTimeout(planoTemporizador);
    planoTemporizador = setTimeout(guardarPlano, 500);
  });
}

function dibujarPlano() {
  const caja = document.getElementById("plan-box");
  caja.hidden = !(mesasListas && planoListo && mesas.length > 0);
  if (caja.hidden) return;

  planoPosiciones = posicionesDelPlano();
  if (!mesas.some((m) => m.id === planoElegida)) planoElegida = null;

  const suelo = document.getElementById("plan-floor");
  suelo.replaceChildren();
  for (const mesa of mesas) {
    const ocupados = ocupacionDe(mesa);
    const sePasa = mesa.capacity !== null && ocupados > mesa.capacity;

    const elemento = document.createElement("div");
    elemento.className = "plan-mesa " + claseDeColorMesa(mesa.id) + (sePasa ? " over" : "") + (mesa.id === planoElegida ? " elegida" : "");
    elemento.dataset.id = String(mesa.id);
    elemento.tabIndex = 0;
    elemento.setAttribute("role", "button");
    const cuenta = mesa.capacity === null ? String(ocupados) : `${ocupados}/${mesa.capacity}`;
    elemento.title = `${mesa.name}: ${cuenta}`;
    elemento.setAttribute("aria-label", `${mesa.name}, ${cuenta}${sePasa ? ", se pasa de sus lugares" : ""}. Arrástrala o usa las flechas para moverla; Enter para ver quién está sentado.`);

    const nombre = document.createElement("span");
    nombre.className = "plan-nombre";
    nombre.textContent = mesa.name;
    const numero = document.createElement("span");
    numero.className = "plan-cuenta";
    numero.textContent = cuenta;
    elemento.append(nombre, numero);

    colocarMesaEnPlano(elemento, planoPosiciones[mesa.id]);
    activarMovimientoDeMesa(elemento, mesa);
    suelo.appendChild(elemento);
  }
  dibujarDetalleDelPlano();
}

document.getElementById("plan-reset").addEventListener("click", async () => {
  const yaUbicadas = mesas.some((m) => typeof m.pos_x === "number");
  if (yaUbicadas) {
    const seguro = await confirmar({
      titulo: "Acomodar en filas",
      mensaje: "Todas las mesas vuelven a quedar en filas ordenadas y se pierde el orden que armaste en el plano.",
      confirmar: "Acomodar",
    });
    if (!seguro) return;
  }
  for (const [id, p] of Object.entries(posicionesEnFilas())) recordarPosicion(Number(id), p);
  dibujarPlano();
  guardarPlano();
});
