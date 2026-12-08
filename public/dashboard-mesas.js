// Panel: mesas (lugares, aviso de mesa llena, sentar y mover invitados) y la mesa de los novios.

// --- Mesas -----------------------------------------------------------------

// Cada mesa tiene su color (según su id, así no cambia al borrar otras): 10 colores que se repiten.
// Siempre va con el nombre de la mesa escrito, el color solo ayuda a ubicarla de un vistazo.
const COLORES_DE_MESA = 10;

function claseDeColorMesa(id) {
  return "mesa-c" + (((id % COLORES_DE_MESA) + COLORES_DE_MESA) % COLORES_DE_MESA);
}

// Etiqueta con el nombre de la mesa y su color.
function etiquetaDeMesa(id, nombre) {
  const etiqueta = document.createElement("span");
  etiqueta.className = "mesa-chip " + claseDeColorMesa(id);
  etiqueta.textContent = nombre;
  return etiqueta;
}

// Celda "Mesa" de la lista de invitados.
function celdaDeMesa(g) {
  const nombre = nombreDeMesa(g.table_id);
  const td = celda(nombre || "—", "Mesa");
  if (nombre) td.replaceChildren(etiquetaDeMesa(g.table_id, nombre));
  return td;
}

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

// La mesa de los novios (migración 017): siempre tiene los 2 lugares de la pareja, que cuentan en sus lugares (capacity).
// Los otros lugares son para familia o amigos. Se crea al agregarle el primer lugar; null = todavía no existe.
const LUGARES_DE_LOS_NOVIOS = 2;
const MAX_LUGARES_EXTRA_NOVIOS = 20;

function mesaDeLosNovios() {
  return mesas.find((m) => m.head) || null;
}

function ocupacionDe(mesa) {
  return (mesa.head ? LUGARES_DE_LOS_NOVIOS : 0) + invitados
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

  const punto = document.createElement("i");
  punto.className = "seat-dot " + g.status;
  punto.setAttribute("aria-hidden", "true");
  li.appendChild(punto);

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
        : plural(g.passes, "invitado", "invitados") + " · sin responder";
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

// La fila fija de la pareja en la mesa de los novios (no se mueve ni se quita).
function filaDeLosNovios() {
  const li = document.createElement("li");
  li.className = "seat-novios";
  const punto = document.createElement("i");
  punto.className = "seat-dot novios";
  punto.setAttribute("aria-hidden", "true");
  const nombre = document.createElement("span");
  nombre.className = "seat-name";
  nombre.textContent = nombresPareja;
  const detalle = document.createElement("span");
  detalle.className = "seat-people muted";
  detalle.textContent = "los novios · 2 lugares fijos";
  nombre.appendChild(detalle);
  li.append(punto, nombre);
  return li;
}

// Cambia los lugares para familia o amigos de la mesa de los novios (la crea si todavía no existe).
let cambiandoNovios = false;
async function cambiarLugaresDeLosNovios(extra) {
  if (cambiandoNovios || extra < 0 || extra > MAX_LUGARES_EXTRA_NOVIOS) return;
  const mesa = mesaDeLosNovios();
  cambiandoNovios = true;
  const { ok, datos } = mesa
    ? await pedir(`/api/tables/${mesa.id}`, "PUT", { extra })
    : await pedir("/api/tables", "POST", { head: true, extra });
  cambiandoNovios = false;
  if (!ok) await avisar("No se pudo cambiar", mensajeDe(datos));
  cargar();
}

// «Lugares para familia o amigos: − N +»
function contadorDeLosNovios(mesa) {
  const extra = mesa ? mesa.capacity - LUGARES_DE_LOS_NOVIOS : 0;
  const caja = document.createElement("div");
  caja.className = "novios-lugares";
  const texto = document.createElement("span");
  texto.textContent = "Lugares para familia o amigos";
  const menos = boton("−", "btn-ghost btn-small", () => cambiarLugaresDeLosNovios(extra - 1), "Un lugar menos en la mesa de los novios");
  menos.disabled = extra === 0;
  const numero = document.createElement("strong");
  numero.textContent = String(extra);
  numero.setAttribute("aria-live", "polite");
  const mas = boton("+", "btn-ghost btn-small", () => cambiarLugaresDeLosNovios(extra + 1), "Un lugar más en la mesa de los novios");
  mas.disabled = extra >= MAX_LUGARES_EXTRA_NOVIOS;
  const contador = document.createElement("span");
  contador.className = "novios-contador";
  contador.append(menos, numero, mas);
  caja.append(texto, contador);
  return caja;
}

// Tarjeta de la mesa de los novios cuando todavía no existe: solo la pareja y el contador para agregar lugares.
function tarjetaNoviosSinCrear() {
  const tarjeta = document.createElement("article");
  tarjeta.className = "table-card novios-card";
  const cabecera = document.createElement("header");
  const titulo = document.createElement("h3");
  titulo.textContent = "Mesa de los novios";
  const estado = document.createElement("span");
  estado.className = "pill pending";
  estado.textContent = "Solo ustedes dos";
  cabecera.append(titulo, estado);
  const lista = document.createElement("ul");
  lista.className = "seat-list";
  lista.appendChild(filaDeLosNovios());
  const ayuda = document.createElement("p");
  ayuda.className = "muted";
  ayuda.textContent = "Agrega lugares si quieren sentar a familia o amigos con ustedes.";
  tarjeta.append(cabecera, lista, ayuda, contadorDeLosNovios(null));
  return tarjeta;
}

function dibujarMesas() {
  const seccion = document.getElementById("tables-section");
  seccion.hidden = !mesasListas;
  if (!mesasListas) return;

  const rejilla = document.getElementById("tables-grid");
  rejilla.replaceChildren();
  if (mesaNoviosLista && !mesaDeLosNovios()) rejilla.appendChild(tarjetaNoviosSinCrear());

  for (const mesa of mesas) {
    const ocupados = ocupacionDe(mesa);
    const limite = mesa.capacity;
    const tarjeta = document.createElement("article");
    tarjeta.className = "table-card mesa-color " + claseDeColorMesa(mesa.id) + (mesa.head ? " novios-card" : "");

    const cabecera = document.createElement("header");
    const titulo = document.createElement("h3");
    titulo.textContent = mesa.name;
    cabecera.appendChild(titulo);

    // El estado de la mesa va en la etiqueta (con texto) y en la barra; el color de la tarjeta es el de la mesa.
    const estado = document.createElement("span");
    estado.className = "pill";
    if (limite === null) {
      estado.classList.add("pending");
      estado.textContent = plural(ocupados, "persona", "personas") + " · sin límite";
    } else if (ocupados > limite) {
      estado.classList.add("declined");
      estado.textContent = `${ocupados} de ${limite} · se pasa por ${ocupados - limite}`;
      tarjeta.classList.add("over");
    } else if (ocupados === limite) {
      estado.classList.add("confirmed");
      estado.textContent = `${ocupados} de ${limite} · llena`;
      tarjeta.classList.add("full");
    } else if (ocupados >= limite * 0.8 || limite - ocupados === 1) {
      estado.classList.add("warn");
      tarjeta.classList.add("casi");
      estado.textContent = `${ocupados} de ${limite} · casi llena`;
    } else if (ocupados === 0) {
      estado.classList.add("pending");
      estado.textContent = `0 de ${limite} · vacía`;
    } else {
      estado.classList.add("open");
      estado.textContent = `${ocupados} de ${limite} · quedan ${limite - ocupados}`;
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
    if (mesa.head) {
      const lista = document.createElement("ul");
      lista.className = "seat-list";
      lista.appendChild(filaDeLosNovios());
      for (const g of sentados) lista.appendChild(filaDeAsiento(g, mesa));
      tarjeta.appendChild(lista);
      tarjeta.appendChild(contadorDeLosNovios(mesa));
      rejilla.appendChild(tarjeta);
      continue;
    } else if (sentados.length === 0) {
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
  dibujarBarraAutoSentar();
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

// --- Sentar automáticamente ---------------------------------------------------
// Sienta a quienes no tienen mesa (menos los que no vienen). A quien ya tiene mesa no se lo mueve.
// Las familias van juntas (a la mesa donde ya hay alguien de su familia, si cabe); primero los grupos con gente que
// confirmó y los más grandes. La mesa de los novios nunca se usa (ahí se sienta a mano). Se prefiere una mesa con gente del mismo tipo (Familia, Pareja, Soltero) y la que
// quede más llena (así no se reparten unos pocos en muchas mesas). Las mesas sin límite se usan al final.
// Antes de guardar se muestra la propuesta; después queda un botón para deshacerla.

let ultimoAutoSentado = null; // [{ guest_id, table_id }] de la última vez, para «Deshacer»

function propuestaDeAsientos() {
  // La mesa de los novios no se llena sola: ahí la pareja sienta a mano a quien quiera.
  const libres = new Map(mesas.map((m) => [m.id, m.head ? 0 : m.capacity === null ? Infinity : m.capacity - ocupacionDe(m)]));
  const ocupantes = new Map(mesas.map((m) => [m.id, invitados.filter((g) => g.table_id === m.id)]));

  const grupos = [];
  const porFamilia = new Map();
  for (const g of invitados) {
    if (g.table_id !== null || g.status === "declined" || lugaresQueOcupa(g) === 0) continue;
    const familia = familiasListas && g.family_id !== null ? g.family_id : null;
    if (familia === null) grupos.push({ familia: null, miembros: [g] });
    else {
      if (!porFamilia.has(familia)) {
        porFamilia.set(familia, { familia, miembros: [] });
        grupos.push(porFamilia.get(familia));
      }
      porFamilia.get(familia).miembros.push(g);
    }
  }
  const lugaresDe = (miembros) => miembros.reduce((suma, g) => suma + lugaresQueOcupa(g), 0);
  const confirmadosDe = (miembros) => miembros.filter((g) => g.status === "confirmed").reduce((suma, g) => suma + g.guests_count, 0);
  grupos.sort((a, b) => (confirmadosDe(b.miembros) > 0) - (confirmadosDe(a.miembros) > 0) || lugaresDe(b.miembros) - lugaresDe(a.miembros));

  function elegirMesa(miembros) {
    const n = lugaresDe(miembros);
    const familia = familiasListas ? miembros[0].family_id : null;
    const tipo = (miembros.find((g) => g.household) || {}).household || null;
    let mejor = null;
    let mejorPuntaje = Infinity;
    for (const mesa of mesas) {
      const quedan = libres.get(mesa.id);
      if (mesa.head || quedan < n) continue;
      const gente = ocupantes.get(mesa.id);
      let puntaje = quedan === Infinity ? 100000 + gente.length : quedan - n; // la que quede más llena
      if (familia !== null && gente.some((g) => g.family_id === familia)) puntaje -= 10000;
      if (tipo && gente.some((g) => g.household === tipo)) puntaje -= 1000;
      if (puntaje < mejorPuntaje) {
        mejor = mesa;
        mejorPuntaje = puntaje;
      }
    }
    return mejor;
  }

  function sentarEn(mesa, miembros) {
    for (const g of miembros) {
      asignaciones.push({ g, mesa });
      ocupantes.get(mesa.id).push(g);
    }
    libres.set(mesa.id, libres.get(mesa.id) - lugaresDe(miembros));
  }

  const asignaciones = [];
  const sinLugar = [];
  for (const grupo of grupos) {
    const mesa = elegirMesa(grupo.miembros);
    if (mesa) {
      sentarEn(mesa, grupo.miembros);
      continue;
    }
    // La familia entera no cabe en ninguna mesa: se reparte de a uno.
    for (const g of grupo.miembros) {
      const sola = elegirMesa([g]);
      if (sola) sentarEn(sola, [g]);
      else sinLugar.push(g);
    }
  }
  return { asignaciones, sinLugar, libres };
}

function personasSinMesa() {
  return invitados.filter((g) => g.table_id === null && g.status !== "declined").reduce((suma, g) => suma + lugaresQueOcupa(g), 0);
}

function dibujarBarraAutoSentar() {
  const barra = document.getElementById("autoseat-bar");
  const sinMesa = personasSinMesa();
  const deshacer = document.getElementById("autoseat-undo");
  deshacer.hidden = !ultimoAutoSentado;
  document.getElementById("autoseat-btn").hidden = sinMesa === 0;
  barra.hidden = !mesas.some((m) => !m.head) || (sinMesa === 0 && !ultimoAutoSentado);
  document.getElementById("autoseat-count").textContent =
    sinMesa === 0 ? "Todos tienen mesa." : plural(sinMesa, "persona", "personas") + " sin mesa";
}

function lineaDePropuesta(g) {
  const li = document.createElement("li");
  li.textContent = g.name + " · " + plural(lugaresQueOcupa(g), "lugar", "lugares") + (g.status === "confirmed" ? "" : " (sin responder)");
  return li;
}

function abrirAutoSentar() {
  const { asignaciones, sinLugar, libres } = propuestaDeAsientos();
  if (asignaciones.length === 0) {
    avisar("No hay lugar", "Las mesas ya están llenas. Crea otra mesa o agrega lugares a una.");
    return;
  }
  const plan = document.getElementById("autoseat-plan");
  plan.replaceChildren();
  for (const mesa of mesas) {
    const aqui = asignaciones.filter((a) => a.mesa.id === mesa.id).map((a) => a.g);
    if (aqui.length === 0) continue;
    const caja = document.createElement("section");
    caja.className = "autoseat-mesa " + claseDeColorMesa(mesa.id);
    const titulo = document.createElement("h3");
    const quedan = libres.get(mesa.id);
    titulo.textContent = mesa.name + (quedan === Infinity ? "" : quedan === 0 ? " · queda llena" : " · quedan " + quedan);
    const lista = document.createElement("ul");
    for (const g of aqui) lista.appendChild(lineaDePropuesta(g));
    caja.append(titulo, lista);
    plan.appendChild(caja);
  }
  if (sinLugar.length) {
    const caja = document.createElement("section");
    caja.className = "autoseat-mesa sin-lugar";
    const titulo = document.createElement("h3");
    titulo.textContent = "No alcanzan los lugares · quedan sin mesa";
    const lista = document.createElement("ul");
    for (const g of sinLugar) lista.appendChild(lineaDePropuesta(g));
    caja.append(titulo, lista);
    plan.appendChild(caja);
  }
  propuestaAbierta = asignaciones.map((a) => ({ guest_id: a.g.id, table_id: a.mesa.id }));
  document.getElementById("autoseat-ok").textContent = "Sentar a " + plural(asignaciones.length, "invitado", "invitados");
  document.getElementById("autoseat-dialog").showModal();
}

let propuestaAbierta = null;

document.getElementById("autoseat-btn").addEventListener("click", abrirAutoSentar);
document.getElementById("autoseat-cancel").addEventListener("click", () => document.getElementById("autoseat-dialog").close());

document.getElementById("autoseat-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!propuestaAbierta) return;
  const boton = document.getElementById("autoseat-ok");
  boton.disabled = true;
  const { ok, datos } = await pedir("/api/seat", "PUT", { seats: propuestaAbierta });
  boton.disabled = false;
  document.getElementById("autoseat-dialog").close();
  if (!ok) return avisar("No se pudo sentar", mensajeDe(datos));
  ultimoAutoSentado = propuestaAbierta;
  propuestaAbierta = null;
  cargar();
});

// Deshacer: vuelven a «Sin mesa» los que se sentaron solos y siguen en esa mesa (si alguien ya se movió a mano, se respeta).
document.getElementById("autoseat-undo").addEventListener("click", async () => {
  const seats = (ultimoAutoSentado || [])
    .filter((s) => invitados.some((g) => g.id === s.guest_id && g.table_id === s.table_id))
    .map((s) => ({ guest_id: s.guest_id, table_id: null }));
  ultimoAutoSentado = null;
  if (seats.length) {
    const { ok, datos } = await pedir("/api/seat", "PUT", { seats });
    if (!ok) await avisar("No se pudo deshacer", mensajeDe(datos));
  }
  cargar();
});
