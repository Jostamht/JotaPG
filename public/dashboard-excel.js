// Panel: descargar la lista en Excel.

// --- Descargar la lista ----------------------------------------------------------

// Arma el archivo de Excel (.xlsx) con TODOS los invitados, no solo los que se ven en la búsqueda.
// Lo escribe public/xlsx.js en el navegador; no se manda nada al servidor.
// Hoja «Invitados»: la lista ordenada por mesa, cada fila con un fondo suave del color de su mesa y la celda
// de la mesa en su color fuerte (los mismos de la pestaña Mesas). Hoja «Por mesa»: cada mesa con sus invitados.
// La primera hoja se puede volver a subir con «Subir desde Excel» (lee los títulos, no la posición de las columnas).

// Los colores de las mesas en modo claro: los mismos que --mesa-0 … --mesa-9 de style.css (el archivo siempre va en claro).
const COLORES_EXCEL_MESA = ["5B7FBF", "CF8650", "6AA57B", "C27497", "8A74B8", "BF9F48", "5A9FAC", "C76A6A", "9A7458", "7A8696"];
const EXCEL = {
  violeta: "6A5793",
  gris: "6B6B6B",
  linea: "E8E8E8",
  sinMesa: "F4F4F4",
  estados: {
    confirmed: { fondo: "E6F6EC", color: "0A7A3C" },
    declined: { fondo: "FDECEE", color: "B00020" },
    pending: { fondo: "F1F1F1", color: "6B6B6B" },
  },
};

function colorExcelDeMesa(id) {
  return COLORES_EXCEL_MESA[((id % COLORES_DE_MESA) + COLORES_DE_MESA) % COLORES_DE_MESA];
}

// El color mezclado con blanco (cuanto = 0 es blanco, 1 es el color entero): para el fondo suave de las filas.
function aclarar(hex, cuanto) {
  return [0, 2, 4]
    .map((i) => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * cuanto).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

// Letras blancas o negras, las que se lean mejor sobre ese color.
function letraSobre(hex) {
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luz = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (luz + 0.05) >= (luz + 0.05) / 0.05 ? "FFFFFF" : "1A1A1A";
}

// Los invitados agrupados por mesa, en el orden de la pestaña Mesas; los que no tienen mesa van al final.
function invitadosPorMesa() {
  const porNombre = (a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" });
  const grupos = (mesasListas ? mesas : []).map((mesa) => ({
    mesa,
    invitados: invitados.filter((g) => g.table_id === mesa.id).sort(porNombre),
  }));
  const sinMesa = invitados.filter((g) => !mesasListas || !mesas.some((m) => m.id === g.table_id)).sort(porNombre);
  if (sinMesa.length) grupos.push({ mesa: null, invitados: sinMesa });
  return grupos.filter((grupo) => grupo.invitados.length);
}

function resumenDeLaLista() {
  const confirmados = invitados.filter((g) => g.status === "confirmed");
  const personas = confirmados.reduce((suma, g) => suma + g.guests_count, 0);
  const pendientes = invitados.filter((g) => g.status === "pending").length;
  const noVienen = invitados.filter((g) => g.status === "declined").length;
  return (
    `${plural(invitados.length, "invitado", "invitados")} · ${plural(confirmados.length, "confirmó", "confirmaron")} ` +
    `(${plural(personas, "persona", "personas")}) · ${plural(pendientes, "pendiente", "pendientes")} · ` +
    `${plural(noVienen, "no viene", "no vienen")} · descargada el ${new Date().toLocaleDateString("es")}`
  );
}

// Hoja «Invitados».
function hojaDeInvitados(grupos) {
  const columnas = [
    ...(mesasListas ? [{ titulo: "Mesa", ancho: 18 }] : []),
    { titulo: "Invitado", ancho: 30 },
    { titulo: "Celular", ancho: 16 },
    { titulo: "Invitados", ancho: 11, centro: true },
    { titulo: "Estado", ancho: 16, centro: true },
    { titulo: "Personas que vienen", ancho: 13, centro: true },
    ...(hogaresListos ? [{ titulo: "Tipo", ancho: 12 }] : []),
    ...(familiasListas ? [{ titulo: "Familia", ancho: 22 }] : []),
    { titulo: "Mensaje", ancho: 48, envolver: true },
  ];
  const ultima = letraExcel(columnas.length - 1);
  const filas = [
    [{ v: "Lista de invitados" + (nombresPareja ? " · " + nombresPareja : ""), e: { negrita: true, tamano: 16, color: EXCEL.violeta } }],
    [{ v: resumenDeLaLista(), e: { tamano: 10, color: EXCEL.gris } }],
    [],
    columnas.map((c) => ({
      v: c.titulo,
      e: { negrita: true, color: "FFFFFF", fondo: EXCEL.violeta, envolver: true, horizontal: c.centro ? "center" : undefined },
    })),
  ];

  for (const { mesa, invitados: lista } of grupos) {
    const color = mesa ? colorExcelDeMesa(mesa.id) : null;
    lista.forEach((g, i) => {
      // Fondo suave del color de la mesa; la última fila de cada mesa lleva una línea de su color para separar las mesas.
      const base = {
        fondo: color ? aclarar(color, 0.16) : undefined,
        borde: i === lista.length - 1 ? color || "BBBBBB" : EXCEL.linea,
        vertical: "center",
      };
      const estado = EXCEL.estados[g.status];
      const valores = {
        Mesa: mesa
          ? { v: mesa.name, e: { ...base, fondo: color, color: letraSobre(color), negrita: true } }
          : { v: "Sin mesa", e: { ...base, fondo: EXCEL.sinMesa, color: EXCEL.gris } },
        Invitado: { v: g.name, e: { ...base, negrita: true } },
        Celular: g.phone || "", // texto, para que Excel no le cambie el formato al número
        Invitados: g.passes,
        Estado: { v: ESTADOS[g.status], e: { ...base, fondo: estado.fondo, color: estado.color, negrita: true, horizontal: "center" } },
        "Personas que vienen": g.status === "confirmed" ? g.guests_count : 0,
        Tipo: TIPOS[g.household] || "",
        Familia: familiasListas ? nombreDeFamilia(g.family_id) : "",
        Mensaje: g.message || "",
      };
      filas.push(
        columnas.map((c) => {
          const v = valores[c.titulo];
          if (v !== null && typeof v === "object") return v;
          return { v, e: { ...base, horizontal: c.centro ? "center" : undefined, envolver: c.envolver } };
        })
      );
    });
  }

  return {
    nombre: "Invitados",
    anchos: columnas.map((c) => c.ancho),
    filas,
    encabezado: 3,
    unir: [`A1:${ultima}1`, `A2:${ultima}2`],
    altos: { 0: 26, 3: 32 },
    acostada: true,
    sinLineas: true,
  };
}

// Hoja «Por mesa»: una franja del color de cada mesa con su nombre y sus lugares, y debajo sus invitados.
function hojaPorMesa(grupos) {
  const titulos = ["Invitado", "Estado", "Lugares", "Celular"];
  const filas = [
    [{ v: "Invitados por mesa" + (nombresPareja ? " · " + nombresPareja : ""), e: { negrita: true, tamano: 16, color: EXCEL.violeta } }],
    [{ v: "Lugares: los que confirmaron; de quien no respondió, sus invitados; quien no viene, ninguno.", e: { tamano: 10, color: EXCEL.gris } }],
    [],
  ];
  const unir = ["A1:D1", "A2:D2"];
  const altos = { 0: 26 };

  for (const { mesa, invitados: lista } of grupos) {
    const color = mesa ? colorExcelDeMesa(mesa.id) : "9A9A9A";
    const ocupados = mesa ? ocupacionDe(mesa) : lista.reduce((suma, g) => suma + lugaresQueOcupa(g), 0);
    const lugares = mesa && mesa.capacity !== null ? `${ocupados} de ${mesa.capacity} lugares` : plural(ocupados, "lugar", "lugares");
    const n = filas.length;
    filas.push([
      { v: (mesa ? mesa.name : "Sin mesa") + "   ·   " + lugares, e: { negrita: true, tamano: 12, fondo: color, color: letraSobre(color) } },
      { v: "", e: { fondo: color } },
      { v: "", e: { fondo: color } },
      { v: "", e: { fondo: color } },
    ]);
    unir.push(`A${n + 1}:D${n + 1}`);
    altos[n] = 24;
    filas.push(
      titulos.map((t) => ({
        v: t,
        e: { negrita: true, tamano: 10, color: EXCEL.gris, fondo: aclarar(color, 0.16), borde: color, horizontal: t === "Lugares" ? "center" : undefined },
      }))
    );
    // En la mesa de los novios, primero la pareja (sus 2 lugares fijos).
    if (mesa && mesa.head) {
      const base = { borde: EXCEL.linea };
      filas.push([
        { v: nombresPareja, e: { ...base, negrita: true } },
        { v: "Novios", e: { ...base, color: EXCEL.violeta, negrita: true } },
        { v: LUGARES_DE_LOS_NOVIOS, e: { ...base, horizontal: "center" } },
        { v: "", e: base },
      ]);
    }
    for (const g of lista) {
      const estado = EXCEL.estados[g.status];
      const base = { borde: EXCEL.linea };
      filas.push([
        { v: g.name, e: { ...base, negrita: true } },
        { v: ESTADOS[g.status], e: { ...base, color: estado.color, negrita: true } },
        { v: lugaresQueOcupa(g), e: { ...base, horizontal: "center" } },
        { v: g.phone || "", e: base },
      ]);
    }
    filas.push([]);
  }

  return { nombre: "Por mesa", anchos: [34, 16, 10, 18], filas, unir, altos, sinLineas: true };
}

function letraExcel(n) {
  let letra = "";
  for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) letra = String.fromCharCode(65 + ((n - 1) % 26)) + letra;
  return letra;
}

function descargarLista() {
  const grupos = invitadosPorMesa();
  const hojas = [hojaDeInvitados(grupos)];
  if (mesasListas && mesas.length) hojas.push(hojaPorMesa(grupos));
  const archivo = window.crearXlsx({ hojas });

  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = "invitados-" + (idBoda || "boda") + ".xlsx";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

document.getElementById("download-xlsx").addEventListener("click", descargarLista);
