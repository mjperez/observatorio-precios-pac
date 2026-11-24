/* Trabajador de servicio del Observatorio de Precios.
 * Guarda solo el cascarón público de la aplicación. Las respuestas de la API,
 * las sesiones y las páginas administrativas quedan siempre en red para no
 * dejar datos ajenos en una caché compartida.
 */

const NOMBRE_CACHE = "observatorio-pac-v1";
const RUTAS_PUBLICAS = ["/", "/comparador", "/mapa", "/login"];
const RECURSOS_INICIALES = [
  "/",
  "/comparador",
  "/mapa",
  "/login",
  "/escudo_pac.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches
      .open(NOMBRE_CACHE)
      .then((cache) => cache.addAll(RECURSOS_INICIALES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((claves) =>
        Promise.all(
          claves
            .filter((clave) => clave !== NOMBRE_CACHE)
            .map((clave) => caches.delete(clave)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function esRecursoEstatico(ruta) {
  return (
    ruta.startsWith("/_next/static/") ||
    ruta.startsWith("/_next/image") ||
    ruta === "/favicon.ico" ||
    ruta === "/escudo_pac.png"
  );
}

self.addEventListener("fetch", (evento) => {
  const solicitud = evento.request;
  if (solicitud.method !== "GET") return;

  const url = new URL(solicitud.url);
  if (url.origin !== self.location.origin) return;

  if (esRecursoEstatico(url.pathname)) {
    evento.respondWith(
      caches.match(solicitud).then(
        (enCache) =>
          enCache ||
          fetch(solicitud).then((respuesta) => {
            if (respuesta.ok) {
              const copia = respuesta.clone();
              caches.open(NOMBRE_CACHE).then((cache) => cache.put(solicitud, copia));
            }
            return respuesta;
          }),
      ),
    );
    return;
  }

  if (solicitud.mode === "navigate" && RUTAS_PUBLICAS.includes(url.pathname)) {
    evento.respondWith(
      fetch(solicitud)
        .then((respuesta) => {
          if (respuesta.ok) {
            const copia = respuesta.clone();
            caches.open(NOMBRE_CACHE).then((cache) => cache.put(solicitud, copia));
          }
          return respuesta;
        })
        .catch(async () => (await caches.match(solicitud)) || caches.match("/comparador")),
    );
  }
});
