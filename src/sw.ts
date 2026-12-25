/// <reference lib="webworker" />
// Service worker de Regu (vite-plugin-pwa, estrategia injectManifest).
//
// 1. Uso sin conexión: lo mismo que generaba `generateSW` hasta 0.1 (precarga de la app, toda navegación cae en
//    index.html salvo /api/, y limpieza de cachés viejas). La versión nueva se activa solo cuando la persona acepta
//    «Actualizar» (mensaje SKIP_WAITING de virtual:pwa-register): sin skipWaiting ni clientsClaim automáticos, para no
//    cambiar el plan en medio de una sesión.
// 2. Avisos con la app cerrada (opcionales, «Avisarme» en Ajustes): cuando el navegador despierta al service worker
//    (Periodic Background Sync, solo Chromium con la app instalada) se calcula el mensaje del día con los datos del
//    dispositivo y se muestra como notificación. Nada sale del celu.

import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { fechaLocal } from './datos/hoy.ts';
import { avisoDelDia, ETIQUETA_AVISOS } from './vista/avisos.ts';
import { anotarAvisoNotificado, leerParaAvisos } from './app/almacen-idb.ts';
import { cargarReferencia } from './app/referencia.ts';
import { construirNotificacion, rutasDeNavegacion, urlDeNotificacion, ventanaAEnfocar } from './vista/sw-logica.ts';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Parameters<typeof precacheAndRoute>[0] };

// ---------- Uso sin conexión (igual que antes) ----------

self.addEventListener('message', e => {
  // Solo le hace caso a páginas de este mismo sitio
  if (e.origin !== self.location.origin) return;
  if ((e.data as { type?: string } | null)?.type === 'SKIP_WAITING') void self.skipWaiting();
});

precacheAndRoute(self.__WB_MANIFEST, {});
cleanupOutdatedCaches();
// /privacidad es una página estática aparte (public/privacidad.html, precargada): no tiene que caer en index.html.
// Las rutas son relativas a la carpeta de la app, así que también andan si se sirve desde una subcarpeta.
const rutas = rutasDeNavegacion(self.registration.scope);
registerRoute(new NavigationRoute(createHandlerBoundToURL('privacidad.html'), { allowlist: [rutas.privacidad] }));
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: rutas.excluidas }));

// ---------- Avisos ----------

/** Periodic Background Sync todavía no está en los tipos de TypeScript. */
interface EventoSyncPeriodico extends ExtendableEvent {
  readonly tag: string;
}

async function avisar(): Promise<void> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const guardado = await leerParaAvisos();
  if (!guardado) return;
  const ref = cargarReferencia(guardado.datos?.perfil.planId);
  if (!ref.ok) return;
  const aviso = avisoDelDia({ plan: ref.plan, calendario: ref.calendario, ...guardado, hoy: fechaLocal() });
  if (!aviso) return;
  const { titulo, opciones } = construirNotificacion(aviso, self.registration.scope);
  await self.registration.showNotification(titulo, opciones);
  await anotarAvisoNotificado(aviso.id);
}

self.addEventListener('periodicsync', (e: Event) => {
  const evento = e as EventoSyncPeriodico;
  if (evento.tag !== ETIQUETA_AVISOS) return;
  // Un error acá (datos ilegibles, permiso revocado) solo significa que hoy no hay aviso.
  evento.waitUntil(avisar().catch(() => undefined));
});

/** Tocar el aviso: enfoca la app si ya está abierta (y la lleva a la pantalla del aviso) o la abre. */
async function abrirDesdeAviso(url: string): Promise<void> {
  const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const abierta = ventanaAEnfocar(ventanas, self.registration.scope);
  if (abierta) {
    const enfocada = await abierta.focus();
    await enfocada.navigate(url).catch(() => null);
    return;
  }
  await self.clients.openWindow(url);
}

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(abrirDesdeAviso(urlDeNotificacion(e.notification.data, self.registration.scope)));
});
