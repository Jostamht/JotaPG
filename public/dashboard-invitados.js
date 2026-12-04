// Panel: agregar uno, agregar varios, editar y eliminar invitados.

// --- Selectores de pases (1 a 10) -----------------------------------------

function llenarPases(select, elegido = 1) {
  select.replaceChildren();
  for (let n = 1; n <= 10; n++) {
    const opcion = new Option(String(n), String(n));
    opcion.selected = n === elegido;
    select.appendChild(opcion);
  }
}

// --- Tipo de invitado (opcional): Familia, Pareja o Soltero -------------------

function llenarSelectorDeTipo(select, elegido = "") {
  select.replaceChildren();
  for (const [valor, texto] of [["", "Sin tipo"], ...Object.entries(TIPOS)]) {
    const opcion = new Option(texto, valor);
    opcion.selected = valor === elegido;
    select.appendChild(opcion);
  }
}

// Se llama en cada carga: muestra u oculta el campo y lo llena una sola vez (así lo elegido no se borra al recargar).
function prepararTipoDeInvitado() {
  document.getElementById("add-household-label").hidden = !hogaresListos;
  const select = document.getElementById("add-household");
  if (hogaresListos && select.options.length === 0) llenarSelectorDeTipo(select);
}

// Niños y bebés (opcional): se muestran los campos solo si la migración 014 ya se corrió.
function prepararEdadesDeInvitado() {
  document.getElementById("add-children-label").hidden = !edadesListas;
  document.getElementById("add-infants-label").hidden = !edadesListas;
}

// --- Mesa o familia nueva desde el formulario de agregar ----------------------
// Al final de cada selector va «+ Nueva mesa…» / «+ Nueva familia…»: al elegirla aparece un campo para el nombre.
// El servidor la crea junto con el invitado (la mesa nueva queda sin límite de lugares).
const NUEVA = "__nueva__";

function agregarOpcionNueva(idSelect, idCampo, idLabel, listo, texto) {
  const select = document.getElementById(idSelect);
  document.getElementById(idLabel).hidden = !listo;
  if (!listo) return;
  if (![...select.options].some((o) => o.value === NUEVA)) select.appendChild(new Option(texto, NUEVA));
  document.getElementById(idCampo).hidden = select.value !== NUEVA;
}

// Se llama en cada carga, después de llenar los selectores de mesa y de familia.
function prepararMesaYFamiliaNuevas() {
  agregarOpcionNueva("add-table", "add-table-new", "add-table-label", mesasListas, "+ Nueva mesa…");
  agregarOpcionNueva("add-family", "add-family-new", "add-family-label", familiasListas, "+ Nueva familia…");
}

for (const [idSelect, idCampo] of [["add-table", "add-table-new"], ["add-family", "add-family-new"]]) {
  document.getElementById(idSelect).addEventListener("change", (e) => {
    const campo = document.getElementById(idCampo);
    campo.hidden = e.target.value !== NUEVA;
    if (!campo.hidden) campo.focus();
  });
}

// Lo que se manda: el nombre elegido, o el escrito si es nueva. null = falta escribir el nombre de la nueva.
function elegidoONuevo(idSelect, idCampo) {
  const valor = document.getElementById(idSelect).value;
  if (valor !== NUEVA) return valor;
  return document.getElementById(idCampo).value.trim() || null;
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

  const mesa = mesasListas ? elegidoONuevo("add-table", "add-table-new") : "";
  const familia = familiasListas ? elegidoONuevo("add-family", "add-family-new") : "";
  if (mesa === null) return mostrar(aviso, "Escribe el nombre de la mesa nueva.", "bad");
  if (familia === null) return mostrar(aviso, "Escribe el nombre de la familia nueva.", "bad");

  enviar.disabled = true;
  mostrar(aviso, "Agregando…");
  const { ok, datos } = await pedir("/api/guests", "POST", {
    guests: [
      {
        line: 1,
        name: nombre.value,
        passes: pases.value,
        phone: celular.value,
        table: mesa,
        family: familia,
        household: hogaresListos ? document.getElementById("add-household").value : "",
        children: edadesListas ? document.getElementById("add-children").value : "",
        infants: edadesListas ? document.getElementById("add-infants").value : "",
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
  if (hogaresListos) document.getElementById("add-household").value = "";
  document.getElementById("add-children").value = "0";
  document.getElementById("add-infants").value = "0";
  // Si se creó una mesa o familia, queda elegida para el siguiente invitado.
  for (const [idSelect, idCampo, valor] of [["add-table", "add-table-new", mesa], ["add-family", "add-family-new", familia]]) {
    const select = document.getElementById(idSelect);
    if (select.value !== NUEVA) continue;
    select.appendChild(new Option(valor, valor));
    select.value = valor;
    document.getElementById(idCampo).value = "";
    document.getElementById(idCampo).hidden = true;
  }
  nombre.focus();
  cargar();
});

// --- Agregar varios --------------------------------------------------------

// Cada línea: nombre, pases, celular y (opcional) mesa, familia, tipo (Familia, Pareja o Soltero), niños y bebés. Separados por coma, punto y coma o tabulador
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
      household: partes[5] ?? "",
      children: partes[6] ?? "",
      infants: partes[7] ?? "",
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
    { guests: filas.map(({ line, name, passes, phone, table, family, household, children, infants }) => ({ line, name, passes, phone, table, family, household, children, infants })) }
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
  document.getElementById("edit-household-label").hidden = !hogaresListos;
  if (hogaresListos) llenarSelectorDeTipo(document.getElementById("edit-household"), g.household || "");
  document.getElementById("edit-children-label").hidden = !edadesListas;
  document.getElementById("edit-infants-label").hidden = !edadesListas;
  document.getElementById("edit-children").value = g.children || 0;
  document.getElementById("edit-infants").value = g.infants || 0;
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
  if (hogaresListos) cambios.household = document.getElementById("edit-household").value;
  if (edadesListas) {
    cambios.children = document.getElementById("edit-children").value;
    cambios.infants = document.getElementById("edit-infants").value;
  }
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
