import { NextRequest, NextResponse } from "next/server";
import { createClient as createAnonClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import {
  ErrorParametro,
  leerParametrosComparador,
  ordenar,
  resumir,
  type FilaComparador,
} from "@/lib/comparador";

export const dynamic = "force-dynamic";

type ClientePublico = ReturnType<typeof createAnonClient<Database>>;

function clientePublico(): ClientePublico {
  return createAnonClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

// El número de comercios activos cambia con baja frecuencia. Se comparte
// durante un minuto entre las peticiones que atiende una misma instancia para
// que el comparador no espere una segunda consulta a la base en cada lectura.
const TTL_COMERCIOS_MS = 60_000;
let cacheComercios: { promesa: Promise<number>; fecha: number } | null = null;

function totalComerciosActivos(supabase: ClientePublico) {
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

// Caché corta con coalescencia de promesas por producto y punto de referencia:
// bajo ráfagas de usuarios concurrentes evita duplicar la misma consulta RPC.
const TTL_PRECIOS_MS = 30_000;
const MAX_ENTRADAS_CACHE = 200;
const cachePrecios = new Map<
  string,
  { promesa: Promise<{ data: FilaRpc[] | null; error: string | null }>; fecha: number }
>();

function consultarPreciosComparador(
  supabase: ClientePublico,
  producto: number,
  lat: number | null,
  lng: number | null,
) {
  const latNorm = lat !== null ? lat.toFixed(4) : "";
  const lngNorm = lng !== null ? lng.toFixed(4) : "";
  const clave = `${producto}|${latNorm}|${lngNorm}`;
  const ahora = Date.now();

  const existente = cachePrecios.get(clave);
  if (existente && ahora - existente.fecha < TTL_PRECIOS_MS) {
    return existente.promesa;
  }

  if (cachePrecios.size >= MAX_ENTRADAS_CACHE) {
    for (const [k, v] of cachePrecios.entries()) {
      if (ahora - v.fecha >= TTL_PRECIOS_MS) cachePrecios.delete(k);
    }
    if (cachePrecios.size >= MAX_ENTRADAS_CACHE) {
      const primeraClave = cachePrecios.keys().next().value;
      if (primeraClave !== undefined) cachePrecios.delete(primeraClave);
    }
  }

  const promesa = Promise.resolve(
    supabase
      .rpc("fn_comparador", {
        p_producto: producto,
        p_lat: lat ?? undefined,
        p_lng: lng ?? undefined,
      })
      .then(({ data, error }) => {
        if (error) {
          cachePrecios.delete(clave);
          return { data: null, error: error.message };
        }
        return { data: (data ?? []) as FilaRpc[], error: null };
      }),
  );

  cachePrecios.set(clave, { fecha: ahora, promesa });
  return promesa;
}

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

  const supabase = clientePublico();

  const [resultado, totalComercios] = await Promise.all([
    consultarPreciosComparador(supabase, params.producto, params.lat, params.lng),
    // El comparador solo muestra comercios con precio vigente. El total de
    // comercios activos permite decir cuántos faltaron, sin confundir
    // ausencia de precio con ausencia de venta (tarjeta «no vende / no relevado»).
    totalComerciosActivos(supabase),
  ]);

  if (resultado.error) {
    return NextResponse.json({ error: resultado.error }, { status: 500 });
  }

  const filas = resultado.data ?? [];
  const precios = ordenar(filas, params.orden);
  const primera = filas[0];

  return NextResponse.json(
    {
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
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    },
  );
}
