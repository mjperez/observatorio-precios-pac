import { describe, expect, it } from "vitest";
import { aBloques } from "@/lib/texto_asistente";

describe("aBloques", () => {
  it("separa párrafos por línea en blanco", () => {
    const bloques = aBloques("Primer párrafo.\n\nSegundo párrafo.");
    expect(bloques).toEqual([
      { tipo: "parrafo", texto: "Primer párrafo." },
      { tipo: "parrafo", texto: "Segundo párrafo." },
    ]);
  });

  it("une las líneas de un mismo párrafo", () => {
    const bloques = aBloques("Una frase\nque sigue en la línea siguiente.");
    expect(bloques).toHaveLength(1);
    expect(bloques[0]).toEqual({
      tipo: "parrafo",
      texto: "Una frase que sigue en la línea siguiente.",
    });
  });

  it("reconoce viñetas y las agrupa en una lista", () => {
    const bloques = aBloques("- Aceite: $2.290\n- Arroz: $1.460");
    expect(bloques).toEqual([
      {
        tipo: "lista",
        ordenada: false,
        items: ["Aceite: $2.290", "Arroz: $1.460"],
      },
    ]);
  });

  it("distingue una lista numerada de una con viñetas", () => {
    const bloques = aBloques("1. Primero\n2. Segundo\n\n- Suelto");
    expect(bloques).toEqual([
      { tipo: "lista", ordenada: true, items: ["Primero", "Segundo"] },
      { tipo: "lista", ordenada: false, items: ["Suelto"] },
    ]);
  });

  it("convierte los encabezados en títulos", () => {
    const bloques = aBloques("### Precios vigentes\nAceite a $2.290.");
    expect(bloques).toEqual([
      { tipo: "titulo", texto: "Precios vigentes" },
      { tipo: "parrafo", texto: "Aceite a $2.290." },
    ]);
  });

  it("cierra la lista cuando vuelve el texto corrido", () => {
    const bloques = aBloques("- Dato uno\nCierre del mensaje.");
    expect(bloques).toEqual([
      { tipo: "lista", ordenada: false, items: ["Dato uno"] },
      { tipo: "parrafo", texto: "Cierre del mensaje." },
    ]);
  });

  it("devuelve vacío para un texto en blanco", () => {
    expect(aBloques("   \n\n  ")).toEqual([]);
  });
});
