// Panel: descargar la lista de invitados en PDF, lista para imprimir (hoja carta horizontal).

// Arma el PDF con TODOS los invitados, no solo los que se ven en la búsqueda. Lo escribe public/pdf.js en el navegador.
// Igual que el Excel (dashboard-excel.js, de donde salen los colores y el orden): ordenado por mesa, cada fila con un
// fondo suave del color de su mesa, la celda de la mesa en su color fuerte y el estado en verde, rojo o gris.
function descargarListaPdf() {
  // Las columnas "Mesa", "Tipo" y "Familia" solo van si sus migraciones (009, 013 y 010) ya se corrieron.
  const columnas = [
    ...(mesasListas ? [{ texto: "Mesa", peso: 10 }] : []),
    { texto: "Invitado", peso: 19 },
    { texto: "Celular", peso: 12 },
    { texto: "Invitados", peso: 9, centro: true },
    { texto: "Estado", peso: 13, centro: true },
    { texto: "Personas que vienen", peso: 9, centro: true },
    ...(hogaresListos ? [{ texto: "Tipo", peso: 8 }] : []),
    ...(familiasListas ? [{ texto: "Familia", peso: 14 }] : []),
    { texto: "Mensaje", peso: 25 },
  ];

  const filas = [];
  for (const { mesa, invitados: lista } of invitadosPorMesa()) {
    const color = mesa ? colorExcelDeMesa(mesa.id) : null;
    lista.forEach((g, i) => {
      const estado = EXCEL.estados[g.status];
      const valores = {
        Mesa: mesa
          ? { v: mesa.name, fondo: color, color: letraSobre(color), negrita: true }
          : { v: "Sin mesa", fondo: EXCEL.sinMesa, color: EXCEL.gris },
        Invitado: { v: g.name, negrita: true },
        Celular: g.phone || "",
        Invitados: String(g.passes),
        Estado: { v: ESTADOS[g.status], fondo: estado.fondo, color: estado.color, negrita: true },
        "Personas que vienen": String(g.status === "confirmed" ? g.guests_count : 0),
        Tipo: TIPOS[g.household] || "",
        Familia: familiasListas ? nombreDeFamilia(g.family_id) : "",
        Mensaje: g.message || "",
      };
      filas.push({
        celdas: columnas.map((c) => valores[c.texto]),
        fondo: color ? aclarar(color, 0.16) : undefined,
        // La última fila de cada mesa lleva una línea de su color, para separar las mesas.
        linea: i === lista.length - 1 ? color || "BBBBBB" : undefined,
      });
    });
  }

  const archivo = window.crearPdf({
    titulo: "Lista de invitados · " + nombresPareja,
    lineas: [resumenDeLaLista()],
    columnas,
    filas,
    pie: nombresPareja + " · " + new Date().toLocaleDateString("es"),
    colorTitulo: EXCEL.violeta,
    fondoEncabezado: EXCEL.violeta,
  });

  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = "invitados-" + (idBoda || "boda") + ".pdf";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

document.getElementById("download-pdf").addEventListener("click", descargarListaPdf);
