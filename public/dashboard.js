// Panel: arranque. Se carga al final, cuando ya existe todo lo demás (ver el orden en dashboard.html).

// --- Resto -----------------------------------------------------------------

// El buscador redibuja la lista cuando se deja de escribir un momento, no con cada letra.
let esperaBuscador = null;
document.getElementById("filter").addEventListener("input", () => {
  clearTimeout(esperaBuscador);
  esperaBuscador = setTimeout(dibujarTabla, 150);
});
for (const chip of document.querySelectorAll("#status-filter .chip")) {
  chip.addEventListener("click", () => {
    filtroEstado = chip.dataset.estado;
    dibujarTabla();
  });
}

document.getElementById("logout").addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" });
  window.location.href = "/login";
});

llenarPases(document.getElementById("add-passes"), 1);
cargar();
