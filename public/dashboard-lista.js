// Panel: la lista de invitados (búsqueda y filtro de familia incluidos).

function normalizar(texto) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// Los pases, y si se marcaron niños o bebés, cuántos son: «3 (1 niño, 1 bebé)».
function textoDePases(g) {
  const partes = [];
  if (edadesListas && g.children) partes.push(plural(g.children, "niño", "niños"));
  if (edadesListas && g.infants) partes.push(plural(g.infants, "bebé", "bebés"));
  return partes.length ? `${g.passes} (${partes.join(", ")})` : g.passes;
}

function dibujarTabla() {
  const busqueda = normalizar(document.getElementById("filter").value.trim());
  const filtro = familiasListas ? document.getElementById("family-filter").value : "";
  const visibles = invitados.filter(
    (g) =>
      (!busqueda || normalizar(g.name).includes(busqueda)) &&
      (filtro === "" || (filtro === "none" ? g.family_id === null : String(g.family_id) === filtro))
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
    fila.appendChild(celda(textoDePases(g), "Pases"));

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
  document.getElementById("no-match").hidden = !((busqueda || filtro) && invitados.length > 0 && visibles.length === 0);
}
