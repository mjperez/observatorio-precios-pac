export type Bloque =
  | { tipo: "parrafo"; texto: string }
  | { tipo: "titulo"; texto: string }
  | { tipo: "lista"; items: string[]; ordenada: boolean };

/**
 * El modelo responde con marcas de formato (negritas, viñetas y encabezados).
 * Sin interpretarlas, el usuario lee los asteriscos en pantalla. Este
 * intérprete cubre solo lo que el asistente produce: encabezados, listas,
 * párrafos y negritas en línea. No pretende ser un analizador de Markdown.
 */
export function aBloques(texto: string): Bloque[] {
  const bloques: Bloque[] = [];
  let parrafo: string[] = [];
  let lista: { items: string[]; ordenada: boolean } | null = null;

  const cerrarParrafo = () => {
    if (parrafo.length > 0) {
      bloques.push({ tipo: "parrafo", texto: parrafo.join(" ") });
      parrafo = [];
    }
  };

  const cerrarLista = () => {
    if (lista) {
      bloques.push({
        tipo: "lista",
        items: lista.items,
        ordenada: lista.ordenada,
      });
      lista = null;
    }
  };

  for (const linea of texto.replace(/\r\n/g, "\n").split("\n")) {
    const limpia = linea.trim();

    if (limpia === "") {
      cerrarParrafo();
      cerrarLista();
      continue;
    }

    const titulo = /^#{1,4}\s+(.*)$/.exec(limpia);
    if (titulo) {
      cerrarParrafo();
      cerrarLista();
      bloques.push({ tipo: "titulo", texto: titulo[1] });
      continue;
    }

    const item = /^([-*•]|\d+[.)])\s+(.*)$/.exec(limpia);
    if (item) {
      cerrarParrafo();
      const ordenada = /^\d/.test(item[1]);
      if (!lista || lista.ordenada !== ordenada) {
        cerrarLista();
        lista = { items: [], ordenada };
      }
      lista.items.push(item[2]);
      continue;
    }

    cerrarLista();
    parrafo.push(limpia);
  }

  cerrarParrafo();
  cerrarLista();
  return bloques;
}
