// Panel: agregar invitados desde Excel.
// 1) La pareja descarga una plantilla (.xlsx), 2) la llena y la sube, 3) ve una vista previa con lo que se va a
// agregar y lo que hay que corregir (lo revisa el servidor con "dry_run", con las mismas reglas de siempre),
// 4) guarda solo las filas que están bien. El archivo se lee en el navegador con leerXlsx (public/xlsx.js).

// Columnas de la plantilla. Las opcionales solo van si su migración ya se corrió (igual que en "Descargar la lista").
const COLUMNAS_IMPORTAR = [
  { clave: "name", titulo: "Nombre y apellido", corto: "Invitado", ancho: 28 },
  { clave: "passes", titulo: "Invitados (1 a 10)", corto: "Invitados", ancho: 18 },
  { clave: "phone", titulo: "Celular", corto: "Celular", ancho: 16 },
  { clave: "table", titulo: "Mesa (opcional)", corto: "Mesa", ancho: 18, lista: () => mesasListas },
  { clave: "family", titulo: "Familia (opcional)", corto: "Familia", ancho: 22, lista: () => familiasListas },
  { clave: "household", titulo: "Tipo: Familia, Pareja o Soltero (opcional)", corto: "Tipo", ancho: 26, lista: () => hogaresListos },
  { clave: "children", titulo: "Niños (opcional)", corto: "Niños", ancho: 14, lista: () => edadesListas },
  { clave: "infants", titulo: "Bebés (opcional)", corto: "Bebés", ancho: 14, lista: () => edadesListas },
];
const MAX_FILAS_IMPORTAR = 500; // igual que MAX_PER_REQUEST en lib/guests.js

const importarAviso = document.getElementById("import-feedback");
const importarDialogo = document.getElementById("import-dialog");
const importarArchivo = document.getElementById("import-file");
let importarListos = []; // los invitados del archivo que sí se pueden guardar
let importarConError = []; // { line, name, error } de los que no

// --- Plantilla ---------------------------------------------------------------

function descargarPlantilla() {
  const columnas = COLUMNAS_IMPORTAR.filter((c) => !c.lista || c.lista());
  const archivo = window.crearXlsx({
    hoja: "Invitados",
    anchos: columnas.map((c) => c.ancho),
    filas: [columnas.map((c) => c.titulo)],
  });
  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = "plantilla-invitados.xlsx";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

// --- Leer el archivo -----------------------------------------------------------

// Qué dato trae una columna, según su título (vale la plantilla, la lista descargada del panel o una hoja propia).
function claveDeTitulo(texto) {
  const t = String(texto).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  if (!t) return null;
  if (/celular|telefono|movil|whatsapp|phone/.test(t)) return "phone";
  if (/^tipo|^type/.test(t)) return "household";
  if (/nino|children|kids/.test(t)) return "children";
  if (/bebe|infant|baby/.test(t)) return "infants";
  if (/mesa|table/.test(t)) return "table";
  if (/familia|family/.test(t)) return "family";
  if (/nombre|name|^invitado$/.test(t)) return "name";
  if (/invitados|pases|personas|cupos|passes/.test(t)) return "passes";
  return null;
}

// Un .csv simple (por si lo guardan así): separado por coma, punto y coma o tabulador, con comillas.
function leerCsv(texto) {
  const primera = texto.split(/\r?\n/, 1)[0];
  const separador = [";", "\t", ","].reduce((a, b) => (primera.split(b).length > primera.split(a).length ? b : a), ",");
  const filas = [];
  let celdas = [""];
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (comillas) {
      if (ch === '"' && texto[i + 1] === '"') { celdas[celdas.length - 1] += '"'; i++; }
      else if (ch === '"') comillas = false;
      else celdas[celdas.length - 1] += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === separador) celdas.push("");
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && texto[i + 1] === "\n") i++;
      filas.push(celdas);
      celdas = [""];
    } else celdas[celdas.length - 1] += ch;
  }
  filas.push(celdas);
  return filas.map((c, i) => ({ fila: i + 1, celdas: c.map((x) => x.trim()) }));
}

// De las filas de la hoja a invitados para la API. "line" es el número de fila en Excel.
function invitadosDeFilas(filas) {
  // La fila de títulos: la primera (de las 10 de arriba) que trae el nombre y al menos otra columna conocida.
  let orden = null;
  let desde = 0;
  for (let i = 0; i < Math.min(filas.length, 10); i++) {
    const claves = filas[i].celdas.map(claveDeTitulo);
    if (claves.includes("name") && claves.filter(Boolean).length >= 2) {
      orden = claves.map((c, j) => (c && claves.indexOf(c) === j ? c : null)); // si una clave se repite, vale la primera
      desde = i + 1;
      break;
    }
  }
  // Sin títulos: el mismo orden de la plantilla.
  if (!orden) orden = COLUMNAS_IMPORTAR.map((c) => c.clave);

  const lista = [];
  for (const { fila, celdas } of filas.slice(desde)) {
    if (!celdas.some((c) => c !== "")) continue;
    const g = { line: fila };
    orden.forEach((clave, j) => {
      if (clave && celdas[j] !== undefined && celdas[j] !== "") g[clave] = celdas[j];
    });
    if (!orden.some((clave, j) => clave && celdas[j])) continue; // solo trae columnas que no son de invitados
    if (g.passes === undefined) g.passes = 1;
    lista.push(g);
  }
  return lista;
}

async function revisarArchivo(archivo) {
  if (!archivo) return;
  mostrar(importarAviso, "Revisando el archivo…");
  let filas;
  try {
    if (/\.csv$/i.test(archivo.name)) filas = leerCsv(await archivo.text());
    else {
      if (typeof DecompressionStream === "undefined") throw new Error("viejo");
      filas = await window.leerXlsx(await archivo.arrayBuffer());
    }
  } catch {
    return mostrar(
      importarAviso,
      "No pudimos leer ese archivo. Súbelo como Excel (.xlsx). En Google Sheets: Archivo → Descargar → Microsoft Excel.",
      "bad"
    );
  }

  const lista = invitadosDeFilas(filas);
  if (lista.length === 0) {
    return mostrar(importarAviso, "El archivo no tiene invitados. Escríbelos desde la fila 2, debajo de los títulos.", "bad");
  }
  if (lista.length > MAX_FILAS_IMPORTAR) return mostrar(importarAviso, mensajeDe({ error: "too_many" }), "bad");

  const { ok, datos } = await pedir("/api/guests", "POST", { guests: lista, dry_run: true });
  if (!ok || !datos.dry_run) return mostrar(importarAviso, mensajeDe(datos), "bad");

  mostrar(importarAviso, "");
  const bien = new Set(datos.ok_lines || []);
  importarListos = lista.filter((g) => bien.has(g.line));
  importarConError = datos.failed || [];
  abrirVistaPrevia(lista, datos);
}

// --- Vista previa -------------------------------------------------------------

function abrirVistaPrevia(lista, datos) {
  const errores = new Map(importarConError.map((f) => [f.line, f.error]));
  // Solo las columnas que el archivo trae (más las tres de siempre).
  const columnas = COLUMNAS_IMPORTAR.filter((c, i) => i < 3 || lista.some((g) => g[c.clave] !== undefined));

  const cabeza = document.getElementById("import-head");
  cabeza.replaceChildren();
  // La revisión va junto al nombre, para que en el celular se vea sin desplazar la tabla.
  for (const t of ["Fila", columnas[0].corto, "Revisión", ...columnas.slice(1).map((c) => c.corto)]) {
    const th = document.createElement("th");
    th.textContent = t;
    cabeza.appendChild(th);
  }

  // Primero las filas con error, para que se vean sin bajar.
  const ordenadas = [...lista].sort((a, b) => (errores.has(b.line) ? 1 : 0) - (errores.has(a.line) ? 1 : 0) || a.line - b.line);
  const cuerpo = document.getElementById("import-rows");
  cuerpo.replaceChildren();
  for (const g of ordenadas) {
    const tr = document.createElement("tr");
    const valor = (c) => celda(g[c.clave] === undefined ? "" : String(g[c.clave]));
    tr.appendChild(celda(String(g.line)));
    tr.appendChild(valor(columnas[0]));
    const error = errores.get(g.line);
    const estado = celda(error ? mensajeDe({ error }) : "Listo");
    estado.className = "import-estado " + (error ? "bad" : "ok");
    tr.appendChild(estado);
    for (const c of columnas.slice(1)) tr.appendChild(valor(c));
    if (error) tr.className = "con-error";
    cuerpo.appendChild(tr);
  }

  const n = importarListos.length;
  const m = importarConError.length;
  document.getElementById("import-summary").textContent =
    (n === 1 ? "1 invitado está listo para agregarse." : `${n} invitados están listos para agregarse.`) +
    (m === 1 ? " 1 fila tiene algo que corregir y no se va a agregar: corrígela en el Excel y vuelve a subir solo esa." : "") +
    (m > 1 ? ` ${m} filas tienen algo que corregir y no se van a agregar: corrígelas en el Excel y vuelve a subir solo esas.` : "");

  const nuevos = document.getElementById("import-new");
  nuevos.replaceChildren();
  const crear = [
    [datos.tables_created || [], "Mesas nuevas que se van a crear"],
    [datos.families_created || [], "Familias nuevas que se van a crear"],
  ];
  for (const [nombres, texto] of crear) {
    if (nombres.length === 0) continue;
    const li = document.createElement("li");
    li.textContent = `${texto}: ${nombres.join(", ")}.`;
    nuevos.appendChild(li);
  }
  nuevos.hidden = nuevos.children.length === 0;

  const guardar = document.getElementById("import-save");
  guardar.disabled = n === 0;
  guardar.textContent = n === 1 ? "Agregar 1 invitado" : `Agregar ${n} invitados`;
  document.getElementById("import-dialog-feedback").textContent = "";
  importarDialogo.showModal();
}

// --- Guardar --------------------------------------------------------------------

async function guardarImportados(event) {
  if (importarListos.length === 0) return;
  event.target.disabled = true;
  const { ok, datos } = await pedir("/api/guests", "POST", { guests: importarListos });
  event.target.disabled = false;
  if (!ok && datos.error) {
    document.getElementById("import-dialog-feedback").textContent = mensajeDe(datos);
    return;
  }
  importarDialogo.close();

  const nombres = new Map(importarListos.map((g) => [g.line, g.name]));
  const fallidos = [...importarConError, ...(datos.failed || [])].sort((a, b) => a.line - b.line);
  const agregados = datos.added || 0;
  importarAviso.replaceChildren();
  importarAviso.className = "feedback " + (fallidos.length ? "bad" : "ok");
  const resumen = document.createElement("div");
  resumen.textContent =
    (agregados === 1 ? "Se agregó 1 invitado." : `Se agregaron ${agregados} invitados.`) +
    (fallidos.length ? " Estas filas no se agregaron:" : "");
  importarAviso.appendChild(resumen);
  if (fallidos.length) {
    const ul = document.createElement("ul");
    ul.className = "problems";
    for (const f of fallidos) {
      const li = document.createElement("li");
      const nombre = f.name || nombres.get(f.line);
      li.textContent = `Fila ${f.line}${nombre ? " (" + nombre + ")" : ""}: ${mensajeDe({ error: f.error })}`;
      ul.appendChild(li);
    }
    importarAviso.appendChild(ul);
  }
  importarListos = [];
  importarConError = [];
  if (agregados > 0) cargar();
}

document.getElementById("import-template").addEventListener("click", descargarPlantilla);
document.getElementById("import-pick").addEventListener("click", () => importarArchivo.click());
importarArchivo.addEventListener("change", async () => {
  const archivo = importarArchivo.files[0];
  importarArchivo.value = ""; // así se puede volver a subir el mismo archivo ya corregido
  await revisarArchivo(archivo);
});
document.getElementById("import-cancel").addEventListener("click", () => importarDialogo.close());
document.getElementById("import-save").addEventListener("click", guardarImportados);
