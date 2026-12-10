// Panel: «Ideas para tu boda», en la pestaña Inicio debajo del resumen. Sugiere ideas según la mezcla de invitados
// (solteros, parejas, familias, niños, bebés y cuántas personas son). Usa los datos que ya trae cargar().
// Cada grupo tiene varias ideas; el botón «Otras ideas» muestra la siguiente de cada grupo.

let vueltaDeIdeas = 0;

// Ideas cortas y en palabras simples. Para agregar una, súmala a la lista de su grupo.
const IDEAS = {
  ninos: [
    ["Un rincón para los niños", "Una mesa con hojas para pintar y crayones, cerca de sus papás."],
    ["Comida para los niños", "Un plato sencillo para ellos: pollo, papas fritas o pasta."],
    ["Alguien que cuide a los niños", "Una niñera o un animador para que los papás también disfruten."],
    ["Bolsitas para los niños", "Una bolsita con dulces y un juguete chico para cada niño."],
  ],
  bebes: [
    ["Un lugar tranquilo para los bebés", "Un espacio para cambiarlos y darles de comer."],
    ["Lejos de los parlantes", "Sienta a las familias con bebés lejos de la música fuerte."],
    ["Sillas para bebés", "Pide al salón sillas altas o un lugar para dejar los coches."],
  ],
  solteros: [
    ["El ramo y la liga", "Lanza el ramo y la liga para que los solteros participen."],
    ["Mesas para conocerse", "Mezcla grupos de amigos en las mesas para que se conozcan."],
    ["Un juego para romper el hielo", "Tarjetas con preguntas en las mesas para empezar a conversar."],
  ],
  parejas: [
    ["El baile de los años", "Todas las parejas bailan y se sientan según los años juntos. La que más lleva da un consejo."],
    ["Consejos para los novios", "Cada pareja escribe un consejo en una tarjeta para ustedes."],
    ["Una canción para las parejas", "Una canción lenta solo para las parejas en la pista."],
  ],
  familias: [
    ["Una foto con cada familia", "Unos minutos en el programa para una foto de cada familia con ustedes."],
    ["Las familias juntas", "Sienta a cada familia en la misma mesa o en mesas cercanas."],
    ["Un brindis por la familia", "Pide a alguien de cada familia que diga unas palabras."],
  ],
  grande: [
    ["Que todos vean y escuchen", "Con tantos invitados, una pantalla o buen sonido para los discursos."],
    ["Dos barras", "Con dos barras de bebidas nadie hace fila mucho tiempo."],
    ["Un programa claro", "Un cartel con la hora de cada momento: cena, brindis, baile."],
  ],
  mediana: [
    ["Hora loca", "Disfraces, luces y música fuerte para que todos salgan a bailar."],
    ["Un libro de firmas", "Un cuaderno o una foto grande donde todos dejen un mensaje."],
    ["Fotos instantáneas", "Una cámara instantánea en las mesas para que los invitados tomen fotos."],
  ],
  chica: [
    ["Un brindis de todos", "Cada mesa dice unas palabras para ustedes."],
    ["Cartas para el aniversario", "Cada invitado escribe una carta para abrir en su primer aniversario."],
    ["Una cena larga", "Una sola mesa larga para que todos compartan juntos."],
  ],
};

function ideasDeLaBoda() {
  let personas = 0;
  let ninos = 0;
  let bebes = 0;
  const tipos = { family: 0, couple: 0, single: 0 };
  for (const g of invitados) {
    personas += g.passes;
    ninos += g.children || 0;
    bebes += g.infants || 0;
    if (g.household in tipos) tipos[g.household]++;
  }

  // Qué grupos aplican a esta boda, con el porqué que se muestra al lado.
  const grupos = [];
  if (edadesListas && ninos >= 3) grupos.push(["ninos", plural(ninos, "niño", "niños")]);
  if (edadesListas && bebes >= 1) grupos.push(["bebes", plural(bebes, "bebé", "bebés")]);
  if (hogaresListos && tipos.single >= 4) grupos.push(["solteros", plural(tipos.single, "soltero", "solteros")]);
  if (hogaresListos && tipos.couple >= 4) grupos.push(["parejas", plural(tipos.couple, "pareja", "parejas")]);
  if (hogaresListos && tipos.family >= 3) grupos.push(["familias", plural(tipos.family, "familia", "familias")]);
  if (personas >= 150) grupos.push(["grande", plural(personas, "persona", "personas")]);
  else if (personas >= 40) grupos.push(["mediana", plural(personas, "persona", "personas")]);
  else if (personas > 0) grupos.push(["chica", plural(personas, "persona", "personas")]);

  return grupos.map(([grupo, porque]) => {
    const lista = IDEAS[grupo];
    const [titulo, texto] = lista[vueltaDeIdeas % lista.length];
    return [titulo, porque, texto];
  });
}

function dibujarIdeas() {
  const lista = document.getElementById("ideas-list");
  const ideas = ideasDeLaBoda();
  const items = ideas.map(([titulo, porque, texto]) => {
    const li = document.createElement("li");
    const cabeza = document.createElement("p");
    cabeza.className = "idea-cabeza";
    const t = document.createElement("strong");
    t.textContent = titulo;
    const p = document.createElement("span");
    p.className = "idea-por";
    p.textContent = porque;
    cabeza.append(t, p);
    const d = document.createElement("p");
    d.className = "idea-texto";
    d.textContent = texto;
    li.append(cabeza, d);
    return li;
  });

  // Pista cuando faltan datos para ideas más precisas.
  const faltaTipo = hogaresListos && invitados.length && !invitados.some((g) => g.household);
  const faltaEdad = edadesListas && invitados.length && !invitados.some((g) => g.children || g.infants);
  let pista = "";
  if (!invitados.length) pista = "Agrega invitados para ver ideas para ellos.";
  else if (faltaTipo || faltaEdad) pista = "Marca el tipo y los niños de tus invitados para ver más ideas.";
  if (pista) {
    const li = document.createElement("li");
    li.className = "muted idea-pista";
    li.textContent = pista;
    items.push(li);
  }
  lista.replaceChildren(...items);
  document.getElementById("ideas-refresh").hidden = ideas.length === 0;
}

document.getElementById("ideas-refresh").addEventListener("click", () => {
  vueltaDeIdeas++;
  dibujarIdeas();
});
