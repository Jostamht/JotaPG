// Panel: la lista de invitados (búsqueda, filtros por respuesta, familia, mesa y tipo, y el orden).

// Filtro por respuesta: "" = todos, o confirmed / declined / pending (los botones arriba de la lista).
let filtroEstado = "";

// --- Filtros de mesa y de tipo, y el orden de la lista -----------------------------
// El orden elegido se recuerda en este navegador.

const ORDENES = [
  ["", "Nombre (A a Z)"],
  ["recientes", "Recién agregados primero"],
  ["mas", "Más invitados primero"],
  ["menos", "Menos invitados primero"],
  ["respuesta", "Respuesta"],
  ["mesa", "Mesa"],
  ["familia", "Familia"],
  ["tipo", "Tipo"],
];
const ORDEN_TIPO = { family: 0, couple: 1, single: 2 };
const ORDEN_RESPUESTA = { confirmed: 0, pending: 1, declined: 2 };

function compararTexto(a, b) {
  // Los vacíos (sin mesa, sin familia) van al final; «Mesa 2» va antes que «Mesa 10».
  if (!a !== !b) return a ? -1 : 1;
  return a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });
}

function ordenar(lista, orden) {
  const porNombre = (a, b) => compararTexto(a.name, b.name);
  const reglas = {
    recientes: (a, b) => b.id - a.id,
    mas: (a, b) => b.passes - a.passes || porNombre(a, b),
    menos: (a, b) => a.passes - b.passes || porNombre(a, b),
    respuesta: (a, b) => ORDEN_RESPUESTA[a.status] - ORDEN_RESPUESTA[b.status] || porNombre(a, b),
    mesa: (a, b) => compararTexto(nombreDeMesa(a.table_id), nombreDeMesa(b.table_id)) || porNombre(a, b),
    familia: (a, b) => compararTexto(nombreDeFamilia(a.family_id), nombreDeFamilia(b.family_id)) || porNombre(a, b),
    tipo: (a, b) => (ORDEN_TIPO[a.household] ?? 3) - (ORDEN_TIPO[b.household] ?? 3) || porNombre(a, b),
  };
  return reglas[orden] ? [...lista].sort(reglas[orden]) : lista;
}

// Se llama en cada carga: muestra los filtros que sirven y conserva lo elegido.
function llenarFiltrosDeLista() {
  const mesaFiltro = document.getElementById("table-filter");
  const elegidaMesa = mesaFiltro.value;
  mesaFiltro.hidden = !mesasListas || mesas.length === 0;
  mesaFiltro.replaceChildren(new Option("Todas las mesas", ""), new Option("Sin mesa", "none"));
  for (const mesa of mesas) mesaFiltro.appendChild(new Option(mesa.name, String(mesa.id)));
  mesaFiltro.value = [...mesaFiltro.options].some((o) => o.value === elegidaMesa) ? elegidaMesa : "";

  const tipoFiltro = document.getElementById("type-filter");
  const elegidoTipo = tipoFiltro.value;
  tipoFiltro.hidden = !hogaresListos || invitados.length === 0;
  tipoFiltro.replaceChildren(new Option("Todos los tipos", ""));
  for (const [valor, texto] of Object.entries(TIPOS)) tipoFiltro.appendChild(new Option(texto, valor));
  tipoFiltro.appendChild(new Option("Sin tipo", "none"));
  tipoFiltro.value = elegidoTipo;

  const orden = document.getElementById("sort-by");
  document.getElementById("sort-label").hidden = invitados.length < 2;
  if (orden.options.length === 0) {
    for (const [valor, texto] of ORDENES) {
      // Mesa, familia y tipo solo si esa parte existe.
      if ((valor === "mesa" && !mesasListas) || (valor === "familia" && !familiasListas) || (valor === "tipo" && !hogaresListos)) continue;
      orden.appendChild(new Option(texto, valor));
    }
    orden.value = guardado("jp-orden", "");
    if (orden.selectedIndex < 0) orden.value = "";
  }
}

document.getElementById("table-filter").addEventListener("change", dibujarTabla);
document.getElementById("type-filter").addEventListener("change", dibujarTabla);
document.getElementById("sort-by").addEventListener("change", (e) => {
  guardar("jp-orden", e.target.value);
  dibujarTabla();
});

function normalizar(texto) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// Cuántos invitados tiene, y si se marcaron niños o bebés, cuántos son: «3 (1 niño, 1 bebé)».
function textoDePases(g) {
  const partes = [];
  if (edadesListas && g.children) partes.push(plural(g.children, "niño", "niños"));
  if (edadesListas && g.infants) partes.push(plural(g.infants, "bebé", "bebés"));
  return partes.length ? `${g.passes} (${partes.join(", ")})` : g.passes;
}

function dibujarTabla() {
  const busqueda = normalizar(document.getElementById("filter").value.trim());
  const filtro = familiasListas ? document.getElementById("family-filter").value : "";
  const filtroMesa = mesasListas ? document.getElementById("table-filter").value : "";
  const filtroTipo = hogaresListos ? document.getElementById("type-filter").value : "";
  // Botones del filtro por respuesta: cuántos hay en cada una y cuál está elegido.
  const cuentas = { "": invitados.length, confirmed: 0, declined: 0, pending: 0 };
  for (const g of invitados) cuentas[g.status]++;
  document.getElementById("status-filter").hidden = invitados.length === 0;
  for (const chip of document.querySelectorAll("#status-filter .chip")) {
    chip.setAttribute("aria-pressed", String(chip.dataset.estado === filtroEstado));
    chip.querySelector("span").textContent = `(${cuentas[chip.dataset.estado]})`;
  }

  const visibles = ordenar(
    invitados.filter(
      (g) =>
        (!filtroEstado || g.status === filtroEstado) &&
        (!busqueda || normalizar(g.name).includes(busqueda)) &&
        (filtro === "" || (filtro === "none" ? g.family_id === null : String(g.family_id) === filtro)) &&
        (filtroMesa === "" || (filtroMesa === "none" ? !g.table_id : String(g.table_id) === filtroMesa)) &&
        (filtroTipo === "" || (filtroTipo === "none" ? !g.household : g.household === filtroTipo))
    ),
    document.getElementById("sort-by").value
  );

  // La columna de notas solo aparece si alguien tiene una nota (celular incompleto o mensaje); si no, solo ocuparía espacio.
  const hayNotas = invitados.some((g) => notas(g) !== "—");
  document.getElementById("th-notas").hidden = !hayNotas;

  const tbody = document.getElementById("rows");
  tbody.replaceChildren();
  for (const g of visibles) {
    const fila = document.createElement("tr");
    fila.appendChild(celda(g.name));
    fila.appendChild(celda(g.phone || "—", "Celular")).classList.add("phone");
    fila.appendChild(celda(textoDePases(g), "Invitados"));

    const estado = document.createElement("td");
    const pastilla = document.createElement("span");
    pastilla.className = "pill " + g.status;
    pastilla.textContent = ESTADOS[g.status];
    estado.appendChild(pastilla);
    fila.appendChild(estado);

    fila.appendChild(celda(g.status === "confirmed" ? `${g.guests_count} de ${g.passes}` : "—", "Vienen"));
    if (hogaresListos) fila.appendChild(celda(TIPOS[g.household] || "—", "Tipo"));
    if (familiasListas) fila.appendChild(celda(nombreDeFamilia(g.family_id) || "—", "Familia"));
    if (mesasListas) fila.appendChild(celdaDeMesa(g));
    if (hayNotas) fila.appendChild(celda(notas(g), "Notas"));

    const acciones = document.createElement("td");
    acciones.className = "actions";
    const wa = botonWhatsApp(g);
    if (wa) {
      acciones.appendChild(wa);
      const recordar = botonRecordatorio(g, wa);
      if (recordar) acciones.appendChild(recordar);
    }
    const copiarLink = botonCopiarLink(g);
    if (copiarLink) acciones.appendChild(copiarLink);
    acciones.appendChild(boton("Editar", "btn-ghost", () => abrirEdicion(g), "Editar a " + g.name));
    acciones.appendChild(boton("Eliminar", "btn-danger", () => eliminar(g), "Eliminar a " + g.name));
    fila.appendChild(acciones);

    tbody.appendChild(fila);
  }

  document.getElementById("table").hidden = visibles.length === 0;
  const nadie = document.getElementById("no-match");
  const conFiltro = busqueda || filtro || filtroMesa || filtroTipo;
  nadie.hidden = !((conFiltro || filtroEstado) && invitados.length > 0 && visibles.length === 0);
  nadie.textContent = conFiltro ? "Nadie coincide con esa búsqueda." : "Por ahora no hay nadie aquí.";
}
