// Panel: arranque. Se carga al final, cuando ya existe todo lo demás (ver el orden en dashboard.html).

// --- Resto -----------------------------------------------------------------

document.getElementById("filter").addEventListener("input", dibujarTabla);
document.getElementById("family-filter").addEventListener("change", dibujarTabla);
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
