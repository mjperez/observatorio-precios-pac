import type { ReactNode } from "react";
import { aBloques } from "@/lib/texto_asistente";

function conNegritas(texto: string): ReactNode[] {
  return texto.split(/(\*\*[^*]+\*\*)/g).map((parte, i) => {
    const negrita = /^\*\*([^*]+)\*\*$/.exec(parte);
    if (negrita) {
      return (
        <strong key={i} className="font-semibold">
          {negrita[1]}
        </strong>
      );
    }
    return parte;
  });
}

export function TextoAsistente({ texto }: { texto: string }) {
  const bloques = aBloques(texto);

  return (
    <div className="space-y-1.5 leading-relaxed">
      {bloques.map((bloque, i) => {
        if (bloque.tipo === "titulo") {
          return (
            <p key={i} className="font-semibold">
              {conNegritas(bloque.texto)}
            </p>
          );
        }

        if (bloque.tipo === "lista") {
          const items = bloque.items.map((item, j) => (
            <li key={j}>{conNegritas(item)}</li>
          ));
          return bloque.ordenada ? (
            <ol key={i} className="list-decimal space-y-1 pl-5">
              {items}
            </ol>
          ) : (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {items}
            </ul>
          );
        }

        return <p key={i}>{conNegritas(bloque.texto)}</p>;
      })}
    </div>
  );
}
