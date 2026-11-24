import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import {
  ErrorParametro,
  leerParametrosComparador,
  ordenar,
  resumir,
  type FilaComparador,
} from "@/lib/comparador";

export const dynamic = "force-dynamic";

// El número de comercios activos cambia con baja frecuencia. Se comparte
// durante un minuto entre las peticiones que atiende una misma instancia para
// que el comparador no espere una segunda consulta a la base en cada lectura.
const TTL_COMERCIOS_MS = 60_000;
let cacheComercios: { promesa: Promise<number>; fecha: number } | null = null;

function totalComerciosActivos(supabase: Awaited<ReturnType<typeof createClient>>) {
  const cache = cacheComercios;
  if (cache && Date.now() - cache.fecha < TTL_COMERCIOS_MS) {
    return cache.promesa;
  }
  const promesa = Promise.resolve(
    supabase
      .from("comercios")
      .select("*", { count: "exact", head: true })
      .eq("activo", true)
      .then(({ count }) => count ?? 0),
  );
  cacheComercios = { fecha: Date.now(), promesa };
  return promesa;
}

type FilaRpc = FilaComparador & {
  ref_lat: number | null;
  ref_lng: number | null;
  ref_origen: string | null;
};

/**
 * RF-06 / US-D1. Comparador público: no exige sesión.
 * Devuelve un precio vigente y validado por comercio, ya ordenado, con la
 * distancia al punto del vecino o, si no lo manda, al centroide comunal.
 */
export async function GET(request: NextRequest) {
  let params;
  try {
    params = leerParametrosComparador(request.nextUrl.searchParams);
  } catch (error) {
    if (error instanceof ErrorParametro) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }

  const supabase = await createClient();

  const [{ data, error }, totalComercios] = await Promise.all([
    supabase.rpc("fn_comparador", {
      p_producto: params.producto,
      p_lat: params.lat ?? undefined,
      p_lng: params.lng ?? undefined,
    }),
    // El comparador solo muestra comercios con precio vigente. El total de
    // comercios activos permite decir cuántos faltaron, sin confundir
    // ausencia de precio con ausencia de venta (tarjeta «no vende / no relevado»).
    totalComerciosActivos(supabase),
  ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const filas = (data ?? []) as FilaRpc[];
  const precios = ordenar(filas, params.orden);
  const primera = filas[0];

  return NextResponse.json({
    producto: params.producto,
    orden: params.orden,
    referencia: primera
      ? {
          lat: primera.ref_lat ?? null,
          lng: primera.ref_lng ?? null,
          origen: primera.ref_origen ?? "comuna",
        }
      : null,
    resumen: resumir(filas),
    total_comercios: totalComercios ?? 0,
    precios,
  });
}
