// Prueba de carga ligera sin dependencias externas.
// 50 usuarios concurrentes, 10 iteraciones por usuario, tres rutas públicas.
// Uso: BASE_URL=https://... node scripts/medir_latencia.mjs
const BASE = process.env.BASE_URL || "http://localhost:3000";
const USUARIOS = Number(process.env.USUARIOS || 50);
const ITERACIONES = Number(process.env.ITERACIONES || 10);
const RUTAS = [
  "/api/comparador?producto=1&orden=precio",
  "/comparador",
  "/mapa",
];

const percentil = (valores, p) => {
  const ordenados = [...valores].sort((a, b) => a - b);
  const indice = Math.ceil((p / 100) * ordenados.length) - 1;
  return ordenados[Math.max(0, indice)];
};

async function medir(ruta) {
  const url = new URL(ruta, BASE);
  const latencias = [];
  let errores = 0;
  let estados = {};

  async function usuario() {
    for (let i = 0; i < ITERACIONES; i += 1) {
      const inicio = performance.now();
      try {
        const respuesta = await fetch(url, {
          signal: AbortSignal.timeout(15000),
          headers: { Accept: "text/html,application/json" },
        });
        await respuesta.arrayBuffer();
        latencias.push(performance.now() - inicio);
        estados[respuesta.status] = (estados[respuesta.status] || 0) + 1;
        if (!respuesta.ok) errores += 1;
      } catch {
        errores += 1;
        latencias.push(performance.now() - inicio);
      }
    }
  }

  await Promise.all(Array.from({ length: USUARIOS }, usuario));
  return {
    ruta,
    peticiones: latencias.length,
    errores,
    estados,
    mediana_ms: Math.round(percentil(latencias, 50)),
    p95_ms: Math.round(percentil(latencias, 95)),
    max_ms: Math.round(Math.max(...latencias)),
  };
}

console.log(JSON.stringify({
  fecha: new Date().toISOString(),
  base: BASE,
  usuarios: USUARIOS,
  iteraciones: ITERACIONES,
  resultados: await RUTAS.reduce(async (acumulador, ruta) => {
    const resultados = await acumulador;
    resultados.push(await medir(ruta));
    return resultados;
  }, Promise.resolve([])),
}, null, 2));
