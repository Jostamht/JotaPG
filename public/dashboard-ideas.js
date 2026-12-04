// Panel: «Ideas para tu boda», debajo de WhatsApp. Sugiere actividades según la mezcla de invitados
// (solteros, parejas, familias, niños, bebés y cuántas personas son). Usa los datos que ya trae cargar().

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

  const ideas = [];
  if (edadesListas && ninos >= 3)
    ideas.push([
      "Un rincón para los niños",
      plural(ninos, "niño", "niños"),
      ninos >= 10
        ? "Mesa con hojas para colorear, burbujas y menú infantil. Con tantos niños, un animador o una niñera les cambia la noche a ellos y a sus papás."
        : "Mesa con hojas para colorear, burbujas y menú infantil, cerca de sus papás.",
    ]);
  if (edadesListas && bebes >= 1)
    ideas.push([
      "Un lugar tranquilo para los bebés",
      plural(bebes, "bebé", "bebés"),
      "Un espacio para cambiarlos y darles de comer, y las mesas de esas familias lejos de los parlantes.",
    ]);
  if (hogaresListos && tipos.single >= 4)
    ideas.push([
      "Una noche para los solteros",
      plural(tipos.single, "soltero", "solteros"),
      "Lanzamiento del ramo y de la liga, y mesas que mezclen grupos de amigos para que se conozcan.",
    ]);
  if (hogaresListos && tipos.couple >= 4)
    ideas.push([
      "El baile de los años",
      plural(tipos.couple, "pareja", "parejas"),
      "Bailan todas las parejas y se van sentando según cuántos años llevan juntas; la que más lleva le da un consejo a los novios.",
    ]);
  if (hogaresListos && tipos.family >= 3)
    ideas.push([
      "Una foto con cada familia",
      plural(tipos.family, "familia", "familias"),
      "Un rincón de fotos y unos minutos en el programa para una foto de cada familia con los novios.",
    ]);
  if (personas >= 150)
    ideas.push([
      "Que todos vean y escuchen",
      plural(personas, "persona", "personas"),
      "Una pantalla o buen sonido para los discursos, y dos barras para que nadie haga fila.",
    ]);
  else if (personas >= 40)
    ideas.push([
      "Hora loca",
      plural(personas, "persona", "personas"),
      "Disfraces, luces y batucada cuando la fiesta esté en su punto, para que todos salgan a la pista.",
    ]);
  else if (personas > 0)
    ideas.push([
      "Una boda íntima",
      plural(personas, "persona", "personas"),
      "Un brindis donde cada mesa dice unas palabras, o una carta de cada invitado para abrir en su primer aniversario.",
    ]);
  return ideas;
}

function dibujarIdeas() {
  const lista = document.getElementById("ideas-list");
  const items = ideasDeLaBoda().map(([titulo, porque, texto]) => {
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
  if (!invitados.length) pista = "Agrega invitados para ver ideas pensadas para ellos.";
  else if (faltaTipo || faltaEdad) pista = "Marca el tipo y los niños de tus invitados para ver más ideas.";
  if (pista) {
    const li = document.createElement("li");
    li.className = "muted idea-pista";
    li.textContent = pista;
    items.push(li);
  }
  lista.replaceChildren(...items);
}
