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
const CAMPOS = 'id,name,modifiedTime,appProperties';

export type TipoErrorDrive =
  | 'sin-conexion' | 'popup-bloqueado' | 'cancelado' | 'acceso-denegado' | 'permiso-no-dado' | 'token-vencido'
  | 'sin-permiso' | 'sin-espacio' | 'muchos-pedidos' | 'no-encontrado' | 'servidor' | 'script-no-carga' | 'desconocido';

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

async function pedir(f: typeof fetch, token: string, url: string, init: RequestInit = {}): Promise<Response> {
  let r: Response;
  try {
    r = await f(url, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${token}` } });
  } catch (e) {
    // fetch solo rechaza por red (sin conexión, DNS, bloqueado por una extensión)
    throw new ErrorDrive('sin-conexion', undefined, e instanceof Error ? e.message : undefined);
  }
  if (!r.ok) throw await errorDeRespuesta(r);
  return r;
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
  const o = x as { id?: unknown; name?: unknown; modifiedTime?: unknown; appProperties?: { reguClave?: unknown } } | null;
  if (!o || typeof o.id !== 'string' || typeof o.name !== 'string' || typeof o.modifiedTime !== 'string') throw new ErrorDrive('desconocido', undefined, 'respuesta inesperada');
  return { id: o.id, nombre: o.name, modificado: o.modifiedTime, clave: typeof o.appProperties?.reguClave === 'string' ? o.appProperties.reguClave : '' };
}

/** Las copias de Regu, la más nueva primero. Sin clave, todas las de cualquier plan e ingreso. */
export async function listarCopias(f: typeof fetch, token: string, clave?: string): Promise<CopiaDrive[]> {
  const u = new URL(API);
  u.searchParams.set('q', consultaCopias(clave));
  u.searchParams.set('spaces', 'drive');
  u.searchParams.set('orderBy', 'modifiedTime desc');
  u.searchParams.set('pageSize', '20');
  u.searchParams.set('fields', `files(${CAMPOS})`);
  const cuerpo = (await (await pedir(f, token, u.toString())).json().catch(() => null)) as { files?: unknown } | null;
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

/** Crea la copia (sin `id`) o reemplaza el contenido y el nombre de la que ya existe (con `id`). */
export async function guardarCopia(f: typeof fetch, token: string, x: { clave: string; nombre: string; contenido: string; id?: string }): Promise<CopiaDrive> {
  const appProperties = { regu: 'respaldo', reguClave: x.clave };
  // Drive no deja cambiar el mimeType al actualizar: solo se manda al crear
  const metadatos = x.id ? { name: x.nombre, appProperties } : { name: x.nombre, mimeType: 'application/json', appProperties };
  const limite = `regu-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  const url = `${SUBIDA}${x.id ? `/${encodeURIComponent(x.id)}` : ''}?uploadType=multipart&fields=${encodeURIComponent(CAMPOS)}`;
  const r = await pedir(f, token, url, {
    method: x.id ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${limite}` },
    body: cuerpoMultipart(metadatos, x.contenido, limite),
  });
  return copiaDe(await r.json().catch(() => null));
}

/** El texto del backup guardado en Drive. Después se valida igual que un archivo elegido (leerBackupTexto). */
export async function descargarCopia(f: typeof fetch, token: string, id: string): Promise<string> {
  return (await pedir(f, token, `${API}/${encodeURIComponent(id)}?alt=media`)).text();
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
