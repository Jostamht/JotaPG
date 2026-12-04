// Panel: mesas (lugares, aviso de mesa llena, sentar y mover invitados).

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
    tarjeta.className = "table-card mesa-color " + claseDeColorMesa(mesa.id);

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
