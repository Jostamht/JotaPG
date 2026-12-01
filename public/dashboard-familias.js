// Panel: familias (agrupar invitados, sentar a toda una familia).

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
        const mesaDe = nombreDeMesa(g.table_id);
        if (mesaDe) detalle.appendChild(etiquetaDeMesa(g.table_id, mesaDe));
        detalle.append((mesaDe ? "" : "Sin mesa") + " · " + ESTADOS[g.status]);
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
