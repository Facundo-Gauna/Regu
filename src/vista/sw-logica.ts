// Decisiones puras del service worker (src/sw.ts) para poder probarlas en Node, sin ServiceWorkerGlobalScope.

export interface AvisoParaMostrar {
  id: string;
  titulo: string;
  texto: string;
  ruta: string;
}

export interface NotificacionArmada {
  titulo: string;
  opciones: { body: string; tag: string; icon: string; badge: string; data: { url: string } };
}

/** Título, texto, etiqueta (evita duplicados), íconos y destino del aviso, todo dentro de la app (`scope`). */
export function construirNotificacion(aviso: AvisoParaMostrar, scope: string): NotificacionArmada {
  const icono = new URL('icon-192.png', scope).href;
  const url = new URL(aviso.ruta, scope).href;
  return { titulo: aviso.titulo, opciones: { body: aviso.texto, tag: aviso.id, icon: icono, badge: icono, data: { url } } };
}

/** A dónde lleva tocar la notificación: la url guardada si es de la app; si falta o es de otro sitio, el inicio de la app. */
export function urlDeNotificacion(datos: unknown, scope: string): string {
  const url = (datos as { url?: unknown } | null | undefined)?.url;
  return typeof url === 'string' && url.startsWith(scope) ? url : scope;
}

/** La primera ventana abierta que es de la app (por prefijo del `scope`), o nada. */
export function ventanaAEnfocar<T extends { url: string }>(ventanas: readonly T[], scope: string): T | undefined {
  return ventanas.find(v => v.url.startsWith(scope));
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Rutas de navegación del service worker, relativas a la carpeta donde está la app (`scope`), para que también anden si
 * se sirve desde una subcarpeta. `privacidad` es la página estática aparte; `excluidas` no caen en index.html: la API
 * (en la raíz, donde la llama «Contanos», o bajo la carpeta) y la página de privacidad.
 */
export function rutasDeNavegacion(scope: string): { privacidad: RegExp; excluidas: RegExp[] } {
  const base = escapar(new URL(scope).pathname.replace(/\/?$/, '/'));
  return {
    privacidad: new RegExp(`^${base}privacidad\\/?$`),
    excluidas: [/^\/api\//, new RegExp(`^${base}api\\/`), new RegExp(`^${base}privacidad`)],
  };
}
