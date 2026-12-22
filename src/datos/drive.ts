// Copia opcional del backup en el Google Drive de la persona (T8 de la 0.3).
//
// Los datos siguen en el dispositivo. Drive solo guarda y devuelve el mismo archivo de backup cuando la persona toca
// «Guardar en Drive» o «Cargar desde Drive»; nada se sube solo. Este módulo es el cliente REST de Drive v3 con `fetch`
// inyectado (sin SDK ni dependencias), así que se prueba en Node con un fetch falso. El token lo maneja src/app/drive.tsx
// y vive solo en memoria.
//
// Una copia viva por plan e ingreso: se busca por `appProperties` (regu=respaldo, reguClave=<plan>_ingreso-<año>) y al
// guardar se actualiza ese mismo archivo, con el nombre largo del backup de ese momento. Así no se llenan carpetas de
// copias, cargar no obliga a elegir entre decenas, y las versiones anteriores quedan en el historial de versiones de
// Drive (para archivos que no son de Google, Drive las conserva un tiempo limitado: 30 días o 100 versiones).
// Con el permiso `drive.file` la app solo ve los archivos que creó ella.

import type { DatosUsuario } from '../motor/tipos.ts';
import { nombreRespaldo } from './backup.ts';

/** ID de cliente OAuth «Aplicación web». Es público (va en la app); no existe ni se usa un secreto de cliente. */
export const ID_CLIENTE_GOOGLE = '176324339169-p01hrplj17n4h5guetg8c5vavtggce09.apps.googleusercontent.com';
/** El permiso más chico que sirve: solo los archivos que crea o abre Regu, no el resto del Drive. */
export const PERMISO_DRIVE = 'https://www.googleapis.com/auth/drive.file';
/** Google Identity Services: se carga solo al tocar «Conectar Google Drive», nunca al abrir la app. */
export const SCRIPT_GOOGLE = 'https://accounts.google.com/gsi/client';

const API = 'https://www.googleapis.com/drive/v3/files';
const SUBIDA = 'https://www.googleapis.com/upload/drive/v3/files';
const CAMPOS = 'id,name,modifiedTime,size,appProperties';

/** Cada pedido a Drive se corta a los 30 s: sin esto, una red colgada deja los botones deshabilitados para siempre. */
export const LIMITE_PEDIDO_MS = 30_000;
/** Si Google no contesta el inicio de sesión en 5 minutos (da tiempo a la verificación en dos pasos), se da por fallado y se puede volver a intentar. */
export const LIMITE_INICIO_MS = 300_000;
/** Un backup de Regu pesa unos KB: una copia de más de 10 MB no es un backup y no se descarga entera. */
export const LIMITE_COPIA_BYTES = 10 * 1024 * 1024;

export type TipoErrorDrive =
  | 'sin-conexion' | 'popup-bloqueado' | 'cancelado' | 'acceso-denegado' | 'permiso-no-dado' | 'token-vencido'
  | 'sin-permiso' | 'sin-espacio' | 'muchos-pedidos' | 'no-encontrado' | 'servidor' | 'script-no-carga'
  | 'google-no-responde' | 'tiempo-agotado' | 'muy-grande' | 'desconocido';

export class ErrorDrive extends Error {
  readonly tipo: TipoErrorDrive;
  readonly estado: number | undefined;
  constructor(tipo: TipoErrorDrive, estado?: number, detalle?: string) {
    super(detalle ? `Drive: ${tipo} (${detalle})` : `Drive: ${tipo}`);
    this.name = 'ErrorDrive';
    this.tipo = tipo;
    this.estado = estado;
  }
}

export interface CopiaDrive {
  id: string;
  nombre: string;
  /** Fecha y hora RFC 3339 (UTC) de la última modificación en Drive. */
  modificado: string;
  /** Plan e ingreso de la copia (`claveDrive`). */
  clave: string;
  /** Bytes, si Drive lo informa. */
  tamano?: number;
}

/**
 * La copia de Drive tal como la dejó este dispositivo la última vez que la guardó o la cargó: el id y la fecha que
 * devolvió Drive (reloj del servidor, no del dispositivo). Se guarda en las preferencias, aparte de `ultimoBackup`, que
 * también cambia al descargar o compartir un archivo y por eso no sirve para saber si Drive cambió.
 */
export interface RegistroDrive {
  id: string;
  modificado: string;
}

/**
 * Plan e ingreso, con la misma normalización que el nombre del backup: se toma de `nombreRespaldo` para que las dos
 * nunca difieran (el plan normalizado solo tiene letras, números y guiones, así que los `_` separan bien).
 */
export function claveDrive(datos: DatosUsuario): string {
  return nombreRespaldo(datos).split('_').slice(1, 3).join('_');
}

const literal = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** Consulta de files.list: solo las copias de Regu (y de un plan e ingreso si se pasa la clave), sin las de la papelera. */
export function consultaCopias(clave?: string): string {
  const regu = "appProperties has { key='regu' and value='respaldo' }";
  return clave === undefined
    ? `${regu} and trashed = false`
    : `${regu} and appProperties has { key='reguClave' and value=${literal(clave)} } and trashed = false`;
}

const esTiempo = (e: unknown) => {
  const nombre = (e as { name?: unknown } | null)?.name;
  return nombre === 'TimeoutError' || nombre === 'AbortError';
};

/** fetch rechaza por red (sin conexión, DNS, bloqueado por una extensión) o porque se cumplió el límite de tiempo. */
function errorDeRed(e: unknown): ErrorDrive {
  if (e instanceof ErrorDrive) return e;
  if (esTiempo(e)) return new ErrorDrive('tiempo-agotado');
  return new ErrorDrive('sin-conexion', undefined, e instanceof Error ? e.message : undefined);
}

/** `AbortSignal.timeout` no existe en Safari/iOS anteriores a 16: se arma a mano. */
function señalConLimite(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const c = new AbortController();
  setTimeout(() => c.abort(new DOMException('Tiempo agotado', 'TimeoutError')), ms);
  return c.signal;
}

async function pedir(f: typeof fetch, token: string, url: string, init: RequestInit = {}): Promise<Response> {
  let r: Response;
  try {
    r = await f(url, {
      ...init,
      // La misma señal corta también la lectura del cuerpo
      signal: init.signal ?? señalConLimite(LIMITE_PEDIDO_MS),
      headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${token}` },
    });
  } catch (e) {
    throw errorDeRed(e);
  }
  if (!r.ok) throw await errorDeRespuesta(r);
  return r;
}

/** El JSON de una respuesta correcta; null si no es JSON. Si se cumple el tiempo leyéndolo, «tardó demasiado». */
async function leerJson(r: Response): Promise<unknown> {
  try {
    return await r.json();
  } catch (e) {
    if (esTiempo(e)) throw errorDeRed(e);
    return null;
  }
}

/** Traduce una respuesta HTTP con error de Drive a un tipo que la pantalla sabe explicar. */
export async function errorDeRespuesta(r: Response): Promise<ErrorDrive> {
  let motivo = '';
  try {
    const cuerpo = (await r.json()) as { error?: { errors?: Array<{ reason?: string }> } };
    motivo = cuerpo.error?.errors?.[0]?.reason ?? '';
  } catch {
    /* sin cuerpo JSON: alcanza con el estado */
  }
  const tipo: TipoErrorDrive =
    r.status === 401 ? 'token-vencido'
    : r.status === 403 && motivo === 'storageQuotaExceeded' ? 'sin-espacio'
    : r.status === 429 || (r.status === 403 && /rateLimitExceeded$/i.test(motivo)) ? 'muchos-pedidos'
    : r.status === 403 ? 'sin-permiso'
    : r.status === 404 ? 'no-encontrado'
    : r.status >= 500 ? 'servidor'
    : 'desconocido';
  return new ErrorDrive(tipo, r.status, motivo || undefined);
}

function copiaDe(x: unknown): CopiaDrive {
  const o = x as { id?: unknown; name?: unknown; modifiedTime?: unknown; size?: unknown; appProperties?: { reguClave?: unknown } } | null;
  if (!o || typeof o.id !== 'string' || typeof o.name !== 'string' || typeof o.modifiedTime !== 'string') throw new ErrorDrive('desconocido', undefined, 'respuesta inesperada');
  const copia: CopiaDrive = { id: o.id, nombre: o.name, modificado: o.modifiedTime, clave: typeof o.appProperties?.reguClave === 'string' ? o.appProperties.reguClave : '' };
  // Drive manda el tamaño como texto (int64)
  const tamano = typeof o.size === 'string' || typeof o.size === 'number' ? Number(o.size) : Number.NaN;
  if (Number.isFinite(tamano) && tamano >= 0) copia.tamano = tamano;
  return copia;
}

/** Drive ya dice el tamaño en la lista: una copia demasiado grande no se descarga. */
export function copiaMuyGrande(copia: CopiaDrive): boolean {
  return copia.tamano !== undefined && copia.tamano > LIMITE_COPIA_BYTES;
}

/** Las copias de Regu, la más nueva primero. Sin clave, todas las de cualquier plan e ingreso. */
export async function listarCopias(f: typeof fetch, token: string, clave?: string): Promise<CopiaDrive[]> {
  const u = new URL(API);
  u.searchParams.set('q', consultaCopias(clave));
  u.searchParams.set('spaces', 'drive');
  u.searchParams.set('orderBy', 'modifiedTime desc');
  u.searchParams.set('pageSize', '20');
  u.searchParams.set('fields', `files(${CAMPOS})`);
  const cuerpo = (await leerJson(await pedir(f, token, u.toString()))) as { files?: unknown } | null;
  if (!cuerpo || !Array.isArray(cuerpo.files)) throw new ErrorDrive('desconocido', undefined, 'respuesta inesperada');
  return cuerpo.files.map(copiaDe);
}

/** Cuerpo multipart/related de Drive: primero los metadatos en JSON, después el contenido. */
export function cuerpoMultipart(metadatos: object, contenido: string, limite: string): string {
  return [
    `--${limite}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadatos),
    `--${limite}`,
    'Content-Type: application/json',
    '',
    contenido,
    `--${limite}--`,
    '',
  ].join('\r\n');
}

/**
 * Límite del multipart que no aparece en ninguna de las partes: si el contenido trae el límite (por azar o a propósito),
 * se le agrega un número hasta que no aparezca, así el contenido nunca puede cerrar la parte antes de tiempo.
 */
export function elegirLimite(partes: string[], azar: () => string = () => Math.random().toString(36).slice(2) + Date.now().toString(36)): string {
  const base = `regu-${azar()}`;
  let limite = base;
  for (let i = 0; partes.some(p => p.includes(limite)); i++) limite = `${base}-${i}`;
  return limite;
}

/** Crea la copia (sin `id`) o reemplaza el contenido y el nombre de la que ya existe (con `id`). */
export async function guardarCopia(f: typeof fetch, token: string, x: { clave: string; nombre: string; contenido: string; id?: string }): Promise<CopiaDrive> {
  const appProperties = { regu: 'respaldo', reguClave: x.clave };
  // Drive no deja cambiar el mimeType al actualizar: solo se manda al crear
  const metadatos = x.id ? { name: x.nombre, appProperties } : { name: x.nombre, mimeType: 'application/json', appProperties };
  const limite = elegirLimite([JSON.stringify(metadatos), x.contenido]);
  const url = `${SUBIDA}${x.id ? `/${encodeURIComponent(x.id)}` : ''}?uploadType=multipart&fields=${encodeURIComponent(CAMPOS)}`;
  const r = await pedir(f, token, url, {
    method: x.id ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${limite}` },
    body: cuerpoMultipart(metadatos, x.contenido, limite),
  });
  return copiaDe(await leerJson(r));
}

/**
 * El texto del backup guardado en Drive. Después se valida igual que un archivo elegido (leerBackupTexto).
 * Corta si pasa de `limite` bytes, por la cabecera o mientras se descarga, para no llenar la memoria del celu.
 */
export async function descargarCopia(f: typeof fetch, token: string, id: string, limite = LIMITE_COPIA_BYTES): Promise<string> {
  const r = await pedir(f, token, `${API}/${encodeURIComponent(id)}?alt=media`);
  const largo = Number(r.headers.get('Content-Length'));
  const muyGrande = () => new ErrorDrive('muy-grande');
  if (Number.isFinite(largo) && largo > limite) {
    void r.body?.cancel().catch(() => undefined);
    throw muyGrande();
  }
  try {
    if (!r.body) return '';
    const lector = r.body.getReader();
    const partes: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      total += value.byteLength;
      if (total > limite) {
        void lector.cancel().catch(() => undefined);
        throw muyGrande();
      }
      partes.push(value);
    }
    const todo = new Uint8Array(total);
    let i = 0;
    for (const p of partes) {
      todo.set(p, i);
      i += p.byteLength;
    }
    return new TextDecoder('utf-8').decode(todo); // como Response.text(): UTF-8 y sin la marca BOM
  } catch (e) {
    throw errorDeRed(e);
  }
}

/** Errores de Google Identity Services: `type` viene de error_callback y `error` de la respuesta del token. */
export function errorDeGoogle(e: { type?: string; error?: string } | null | undefined): TipoErrorDrive {
  if (e?.type === 'popup_failed_to_open') return 'popup-bloqueado';
  if (e?.type === 'popup_closed') return 'cancelado';
  if (e?.error === 'access_denied') return 'acceso-denegado';
  return 'desconocido';
}

/** Con el consentimiento granular se puede destildar Drive: sin el permiso no se usa el token. */
export function permisoConcedido(permisos: string | undefined): boolean {
  return (permisos ?? '').split(/\s+/).includes(PERMISO_DRIVE);
}

// ---------- Google Identity Services (sin DOM: el navegador lo conecta en src/app/drive.tsx) ----------

export interface RespuestaToken {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  error?: string;
}

export interface Gis {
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

/** El token de acceso y cuándo vence (ms). Vive solo en memoria. */
export interface SesionDrive {
  token: string;
  expira: number;
}

function revocarCallado(g: Gis, token: string): void {
  try {
    g.accounts.oauth2.revoke(token);
  } catch {
    /* no se pudo avisar a Google: el token vence solo en una hora */
  }
}

/**
 * Abre la ventana de Google y espera el token. Contesta una sola vez: si Google no llama en `limiteMs` rechaza con
 * «google-no-responde», y un token que llega tarde (o después de `cancelar`) no se usa y se revoca.
 */
export function pedirToken(g: Gis, o: { limiteMs?: number; ahora?: () => number } = {}): { promesa: Promise<SesionDrive>; cancelar(): void } {
  let terminado = false;
  let espera: ReturnType<typeof setTimeout> | undefined;
  let resolver!: (s: SesionDrive) => void;
  let rechazar!: (e: ErrorDrive) => void;
  const promesa = new Promise<SesionDrive>((ok, mal) => {
    resolver = ok;
    rechazar = mal;
  });
  const fallar = (tipo: TipoErrorDrive) => {
    if (terminado) return;
    terminado = true;
    clearTimeout(espera);
    rechazar(new ErrorDrive(tipo));
  };
  espera = setTimeout(() => fallar('google-no-responde'), o.limiteMs ?? LIMITE_INICIO_MS);
  try {
    g.accounts.oauth2.initTokenClient({
      client_id: ID_CLIENTE_GOOGLE,
      scope: PERMISO_DRIVE,
      callback: r => {
        if (terminado) {
          if (r.access_token) revocarCallado(g, r.access_token);
          return;
        }
        if (r.error || !r.access_token) return fallar(errorDeGoogle(r));
        if (!permisoConcedido(r.scope)) {
          revocarCallado(g, r.access_token);
          return fallar('permiso-no-dado');
        }
        const segundos = Number(r.expires_in);
        terminado = true;
        clearTimeout(espera);
        resolver({ token: r.access_token, expira: (o.ahora ?? Date.now)() + (Number.isFinite(segundos) && segundos > 0 ? segundos : 3600) * 1000 });
      },
      error_callback: e => fallar(errorDeGoogle(e)),
    }).requestAccessToken();
  } catch {
    fallar('desconocido');
  }
  return { promesa, cancelar: () => fallar('cancelado') };
}

/**
 * Revoca el acceso en Google. true si no queda nada que revocar: sin token, o con el token ya vencido (no sirve para
 * nada y Google contestaría con error, que no es un «no se quitó el acceso»). false si Google no confirmó en `limiteMs`.
 */
export function revocarToken(g: Gis | undefined, sesion: SesionDrive | null, ahora: number, limiteMs = 10_000): Promise<boolean> {
  if (!sesion || sesion.expira <= ahora || !g?.accounts?.oauth2) return Promise.resolve(true);
  return new Promise<boolean>(resolver => {
    let terminado = false;
    const terminar = (ok: boolean) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(espera);
      resolver(ok);
    };
    // Sin conexión Google puede no contestar nunca
    const espera = setTimeout(() => terminar(false), limiteMs);
    try {
      g.accounts.oauth2.revoke(sesion.token, r => terminar(r?.successful !== false && !r?.error));
    } catch {
      terminar(false);
    }
  });
}

/** El `<script>` de Google, visto desde acá: cuándo cargó o falló, y sacarlo. */
export interface ScriptGoogle {
  alCargar(fn: () => void): void;
  alFallar(fn: () => void): void;
  quitar(): void;
}

/**
 * Carga el script de Google una vez (las cargas simultáneas comparten la misma). Cada intento termina una sola vez: si
 * el script falla después de que venció la espera, no vuelve a rechazar ni borra un intento más nuevo.
 */
export function cargadorGoogle(
  entorno: { leer(): Gis | undefined; crear(src: string): ScriptGoogle; enLinea(): boolean },
  limiteMs = 15_000,
): () => Promise<Gis> {
  let carga: { n: number; promesa: Promise<Gis> } | null = null;
  let intentos = 0;
  return () => {
    const ya = entorno.leer();
    if (ya?.accounts?.oauth2) return Promise.resolve(ya);
    if (carga) return carga.promesa;
    const n = ++intentos;
    const promesa = new Promise<Gis>((resolver, rechazar) => {
      let terminado = false;
      const s = entorno.crear(SCRIPT_GOOGLE);
      const fallar = () => {
        if (terminado) return;
        terminado = true;
        clearTimeout(espera);
        if (carga?.n === n) carga = null; // se puede volver a intentar
        s.quitar();
        rechazar(new ErrorDrive(entorno.enLinea() ? 'script-no-carga' : 'sin-conexion'));
      };
      const espera = setTimeout(fallar, limiteMs);
      s.alCargar(() => {
        if (terminado) return;
        const g = entorno.leer();
        if (!g?.accounts?.oauth2) return fallar();
        terminado = true;
        clearTimeout(espera);
        resolver(g);
      });
      s.alFallar(fallar);
    });
    carga = { n, promesa };
    return promesa;
  };
}
