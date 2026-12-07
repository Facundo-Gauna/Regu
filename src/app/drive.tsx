// Conexión con Google Drive en el navegador (Google Identity Services, flujo de token).
//
// - El script de Google se carga recién cuando la persona toca «Conectar Google Drive»: al abrir la app no hay ningún
//   pedido a Google, y como se agrega a mano (no es un import) no entra en el bundle ni en la precarga del service worker.
// - El token de acceso vive solo en esta variable del módulo: no va a localStorage, IndexedDB, al backup ni a la consola.
//   Se pierde al recargar y dura cerca de una hora. No hay token de actualización ni secreto de cliente.
// - «Desconectar» revoca el token en Google y lo borra de la memoria.

import { ErrorDrive, errorDeGoogle, ID_CLIENTE_GOOGLE, permisoConcedido, PERMISO_DRIVE, SCRIPT_GOOGLE } from '../datos/drive.ts';
import { tokenVigente } from '../vista/drive.ts';

interface RespuestaToken {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  error?: string;
}

interface Gis {
  accounts: {
    oauth2: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        callback: (r: RespuestaToken) => void;
        error_callback?: (e: { type?: string }) => void;
      }): { requestAccessToken(opciones?: { prompt?: string }): void };
      revoke(token: string, hecho?: (r: { successful?: boolean; error?: string }) => void): void;
    };
  };
}

const google = (): Gis | undefined => (window as unknown as { google?: Gis }).google;

let carga: Promise<Gis> | null = null;

function cargarGoogle(): Promise<Gis> {
  const ya = google();
  if (ya?.accounts?.oauth2) return Promise.resolve(ya);
  carga ??= new Promise<Gis>((resolver, rechazar) => {
    const s = document.createElement('script');
    s.src = SCRIPT_GOOGLE;
    s.async = true;
    const fallar = () => {
      carga = null; // se puede volver a intentar
      s.remove();
      rechazar(new ErrorDrive(navigator.onLine === false ? 'sin-conexion' : 'script-no-carga'));
    };
    const espera = setTimeout(fallar, 15_000);
    s.onload = () => {
      clearTimeout(espera);
      const g = google();
      if (g?.accounts?.oauth2) resolver(g);
      else fallar();
    };
    s.onerror = () => {
      clearTimeout(espera);
      fallar();
    };
    document.head.append(s);
  });
  return carga;
}

let sesion: { token: string; expira: number } | null = null;

/** El token si sigue vigente; si se venció, se olvida. */
export function tokenDrive(): string | null {
  if (sesion && !tokenVigente(sesion.expira, Date.now())) sesion = null;
  return sesion?.token ?? null;
}

export function olvidarToken(): void {
  sesion = null;
}

/** Abre la ventana de Google. Rechaza con ErrorDrive si se bloquea, se cierra, se niega o falta el permiso de Drive. */
export async function conectarDrive(): Promise<void> {
  const g = await cargarGoogle();
  await new Promise<void>((resolver, rechazar) => {
    const cliente = g.accounts.oauth2.initTokenClient({
      client_id: ID_CLIENTE_GOOGLE,
      scope: PERMISO_DRIVE,
      callback: r => {
        if (r.error || !r.access_token) return rechazar(new ErrorDrive(errorDeGoogle(r)));
        if (!permisoConcedido(r.scope)) {
          g.accounts.oauth2.revoke(r.access_token);
          return rechazar(new ErrorDrive('permiso-no-dado'));
        }
        const segundos = Number(r.expires_in);
        sesion = { token: r.access_token, expira: Date.now() + (Number.isFinite(segundos) && segundos > 0 ? segundos : 3600) * 1000 };
        resolver();
      },
      error_callback: e => rechazar(new ErrorDrive(errorDeGoogle(e))),
    });
    cliente.requestAccessToken();
  });
}

/** Revoca el acceso en Google y lo borra de la memoria. Devuelve false si Google no confirmó la revocación. */
export async function desconectarDrive(): Promise<boolean> {
  const token = sesion?.token;
  sesion = null;
  const g = google();
  if (!token || !g?.accounts?.oauth2) return true;
  return new Promise<boolean>(resolver => {
    // Sin conexión Google puede no contestar nunca: a los 10 s se da por no confirmada
    const espera = setTimeout(() => resolver(false), 10_000);
    try {
      g.accounts.oauth2.revoke(token, r => {
        clearTimeout(espera);
        resolver(r?.successful !== false && !r?.error);
      });
    } catch {
      clearTimeout(espera);
      resolver(false);
    }
  });
}
