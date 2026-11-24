"use client";

import { useEffect } from "react";

/** Registra el trabajador de servicio solo en producción. */
export default function RegistrarServicio() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch(() => undefined);
  }, []);

  return null;
}
