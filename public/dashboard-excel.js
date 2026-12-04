// Panel: descargar la lista en Excel.

// --- Descargar la lista ----------------------------------------------------------

// Arma el archivo de Excel (.xlsx) con TODOS los invitados, no solo los que se ven en la búsqueda.
// Lo escribe public/xlsx.js en el navegador; no se manda nada al servidor.
function descargarLista() {
  // Las columnas "Familia" y "Mesa" solo van si sus migraciones (010 y 009) ya se corrieron.
  const filas = [
    [
      "Invitado",
      "Celular",
      "Invitados",
      "Estado",
      "Personas que vienen",
      ...(familiasListas ? ["Familia"] : []),
      ...(mesasListas ? ["Mesa"] : []),
      "Mensaje",
    ],
  ];
  for (const g of invitados) {
    filas.push([
      g.name,
      g.phone || "", // texto, para que Excel no le cambie el formato al número
      g.passes,
      ESTADOS[g.status],
      g.status === "confirmed" ? g.guests_count : 0,
      ...(familiasListas ? [nombreDeFamilia(g.family_id)] : []),
      ...(mesasListas ? [nombreDeMesa(g.table_id)] : []),
      g.message || "",
    ]);
  }
  const archivo = window.crearXlsx({
    hoja: "Invitados",
    anchos: [28, 16, 8, 16, 20, ...(familiasListas ? [22] : []), ...(mesasListas ? [18] : []), 50],
    filas,
  });

  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = "invitados-" + (idBoda || "boda") + ".xlsx";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

document.getElementById("download-xlsx").addEventListener("click", descargarLista);
