// Panel: descargar la lista de invitados en PDF, lista para imprimir (hoja carta horizontal).

// Arma el PDF con TODOS los invitados, no solo los que se ven en la búsqueda. Lo escribe public/pdf.js en el navegador.
function descargarListaPdf() {
  // Las columnas "Familia" y "Mesa" solo van si sus migraciones (010 y 009) ya se corrieron.
  const columnas = [
    { texto: "Invitado", peso: 24 },
    { texto: "Celular", peso: 14 },
    { texto: "Invitados", peso: 6 },
    { texto: "Estado", peso: 11 },
    { texto: "Personas que vienen", peso: 11 },
    ...(familiasListas ? [{ texto: "Familia", peso: 15 }] : []),
    ...(mesasListas ? [{ texto: "Mesa", peso: 12 }] : []),
    { texto: "Mensaje", peso: 30 },
  ];
  const filas = invitados.map((g) => [
    g.name,
    g.phone || "",
    String(g.passes),
    ESTADOS[g.status],
    String(g.status === "confirmed" ? g.guests_count : 0),
    ...(familiasListas ? [nombreDeFamilia(g.family_id)] : []),
    ...(mesasListas ? [nombreDeMesa(g.table_id)] : []),
    g.message || "",
  ]);

  const confirmados = invitados.filter((g) => g.status === "confirmed");
  const personas = confirmados.reduce((suma, g) => suma + g.guests_count, 0);
  const pendientes = invitados.filter((g) => g.status === "pending").length;
  const noVienen = invitados.filter((g) => g.status === "declined").length;
  const resumen = [
    `${plural(invitados.length, "invitado", "invitados")} · ${plural(confirmados.length, "confirmó", "confirmaron")} (${plural(personas, "persona", "personas")}) · ${plural(pendientes, "pendiente", "pendientes")} · ${plural(noVienen, "no viene", "no vienen")}`,
  ];

  const archivo = window.crearPdf({
    titulo: "Lista de invitados · " + nombresPareja,
    lineas: resumen,
    columnas,
    filas,
    pie: nombresPareja + " · " + new Date().toLocaleDateString("es"),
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
