// Conexión con Google Drive en el navegador (Google Identity Services, flujo de token).
//
// - El script de Google se carga recién cuando la persona toca «Conectar Google Drive»: al abrir la app no hay ningún
//   pedido a Google, y como se agrega a mano (no es un import) no entra en el bundle ni en la precarga del service worker.
// - El token de acceso vive solo en esta variable del módulo: no va a localStorage, IndexedDB, al backup ni a la consola.
//   Se pierde al recargar y dura cerca de una hora. No hay token de actualización ni secreto de cliente.
// - «Desconectar» corta un inicio de sesión que quedó esperando, revoca el token en Google y lo borra de la memoria.
// La lógica (límites de tiempo, contestar una sola vez) está en src/datos/drive.ts y se prueba en Node.

import { cargadorGoogle, ErrorDrive, pedirToken, revocarToken, type Gis, type SesionDrive } from '../datos/drive.ts';
import { tokenVigente } from '../vista/drive.ts';

const google = (): Gis | undefined => (window as unknown as { google?: Gis }).google;

const cargarGoogle = cargadorGoogle({
  leer: google,
  enLinea: () => navigator.onLine !== false,
  crear(src) {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    document.head.append(s);
    return {
      alCargar: fn => { s.onload = fn; },
      alFallar: fn => { s.onerror = fn; },
      quitar: () => s.remove(),
    };
  },
});

let sesion: SesionDrive | null = null;
let pendiente: { cancelar(): void } | null = null;
/** Sube con cada «Desconectar»: un «Conectar» que todavía esperaba el script de Google ya no abre la ventana. */
let vuelta = 0;

/** El token si sigue vigente; si se venció, se olvida. */
export function tokenDrive(): string | null {
  if (sesion && !tokenVigente(sesion.expira, Date.now())) sesion = null;
  return sesion?.token ?? null;
}

/** Olvida el token y, si todavía sirve, lo revoca en Google sin esperar (por ejemplo después de un 403). */
export function olvidarToken(): void {
  const viejo = sesion;
  sesion = null;
  if (viejo) void revocarToken(google(), viejo, Date.now());
}

/**
 * Abre la ventana de Google. Rechaza con ErrorDrive si se bloquea, se cierra, se niega, falta el permiso de Drive o
 * Google no contesta en 5 minutos.
 */
export async function conectarDrive(): Promise<void> {
  const n = vuelta;
  const g = await cargarGoogle();
  if (n !== vuelta) throw new ErrorDrive('cancelado');
  pendiente?.cancelar();
  const pedido = pedirToken(g);
  pendiente = pedido;
  try {
    sesion = await pedido.promesa;
  } finally {
    if (pendiente === pedido) pendiente = null;
  }
}

/** Corta un inicio de sesión en curso, revoca el acceso en Google y lo borra de la memoria. false si Google no confirmó. */
export function desconectarDrive(): Promise<boolean> {
  vuelta++;
  pendiente?.cancelar();
  pendiente = null;
  const viejo = sesion;
  sesion = null;
  return revocarToken(google(), viejo, Date.now());
}
