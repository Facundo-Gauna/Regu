// Decisiones de la pantalla para la copia en Google Drive (sin red ni Google: se prueban en Node).
// Cargar desde Drive nunca reemplaza nada sin preguntar: el texto pasa por la misma validación (leerBackupTexto) y la
// misma confirmación que «Elegir archivo de backup».

import type { CopiaDrive, TipoErrorDrive } from '../datos/drive.ts';
import { fechaLocal } from '../datos/hoy.ts';
import { fechaCorta } from './formato.ts';

export type AccionDrive = 'conectar' | 'guardar' | 'cargar' | 'desconectar';

export function botonesDrive(e: { conectado: boolean; ocupado: boolean; enLinea: boolean }): { acciones: Array<{ accion: AccionDrive; habilitada: boolean }>; aviso: string | null } {
  const red = e.enLinea && !e.ocupado;
  const acciones: Array<{ accion: AccionDrive; habilitada: boolean }> = e.conectado
    ? [{ accion: 'guardar', habilitada: red }, { accion: 'cargar', habilitada: red }, { accion: 'desconectar', habilitada: !e.ocupado }]
    : [{ accion: 'conectar', habilitada: red }];
  return { acciones, aviso: e.enLinea ? null : 'Sin conexión: para usar Drive necesitás internet. Tus datos siguen en este dispositivo.' };
}

/** El token de Google dura cerca de una hora; se da por vencido un minuto antes para no cortar un pedido a la mitad. */
export function tokenVigente(expira: number | null, ahora: number): boolean {
  return expira !== null && expira - 60_000 > ahora;
}

export type ComparacionCopia = 'sin-copia' | 'sin-backup-local' | 'mas-nueva' | 'mas-vieja' | 'misma';

/** Guardar en Drive también anota el último backup: con relojes distintos, 5 minutos de diferencia es la misma copia. */
const MARGEN_MS = 5 * 60_000;

/** Compara la fecha de la copia de Drive con el último backup hecho en este dispositivo. */
export function compararCopia(modificado: string | undefined, ultimoBackup: string | undefined): ComparacionCopia {
  if (modificado === undefined) return 'sin-copia';
  const drive = Date.parse(modificado);
  const local = ultimoBackup === undefined ? NaN : Date.parse(ultimoBackup);
  if (Number.isNaN(drive) || Number.isNaN(local)) return 'sin-backup-local';
  if (Math.abs(drive - local) <= MARGEN_MS) return 'misma';
  return drive > local ? 'mas-nueva' : 'mas-vieja';
}

/**
 * Qué hace «Guardar en Drive». Tocar el botón ya es la decisión de guardar, así que crear la copia o actualizar una más
 * vieja no se vuelve a preguntar. Pisar una copia más nueva (otro dispositivo guardó después) o una de la que este
 * dispositivo no tiene referencia sí se pregunta.
 */
export function decidirGuardado(copia: CopiaDrive | null, ultimoBackup: string | undefined): { accion: 'crear' } | { accion: 'actualizar' | 'confirmar'; id: string } {
  if (!copia) return { accion: 'crear' };
  const c = compararCopia(copia.modificado, ultimoBackup);
  return { accion: c === 'mas-vieja' || c === 'misma' ? 'actualizar' : 'confirmar', id: copia.id };
}

/** La copia del mismo plan e ingreso; si no hay (por ejemplo en un celu nuevo), la más reciente de Regu. */
export function elegirCopiaParaCargar(copias: CopiaDrive[], clave: string): CopiaDrive | null {
  const ordenadas = [...copias].sort((a, b) => Date.parse(b.modificado) - Date.parse(a.modificado));
  return ordenadas.find(c => c.clave === clave) ?? ordenadas[0] ?? null;
}

function fechaHora(iso: string): string {
  const d = new Date(iso);
  return `${fechaCorta(fechaLocal(d))} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Lo que se le dice antes de la confirmación de «Cargar desde Drive». */
export function textoComparacion(c: ComparacionCopia, modificado: string, ultimoBackup: string | undefined): string {
  const drive = fechaHora(modificado);
  switch (c) {
    case 'mas-nueva':
      return `La copia de Drive (${drive}) es más nueva que tu último backup en este dispositivo (${fechaHora(ultimoBackup ?? modificado)}).`;
    case 'mas-vieja':
      return `Ojo: la copia de Drive (${drive}) es más vieja que tu último backup en este dispositivo (${fechaHora(ultimoBackup ?? modificado)}). Si la cargás, perdés lo que cambiaste después.`;
    case 'misma':
      return `La copia de Drive (${drive}) es la de tu último backup.`;
    default:
      return `La copia de Drive es del ${drive}. En este dispositivo todavía no hiciste un backup.`;
  }
}

/** Mensaje claro para cada falla. `reconectar`: el acceso ya no sirve y hay que volver a tocar «Conectar Google Drive». */
export function mensajeErrorDrive(tipo: TipoErrorDrive): { mensaje: string; reconectar: boolean } {
  const m = (mensaje: string, reconectar = false) => ({ mensaje, reconectar });
  switch (tipo) {
    case 'sin-conexion': return m('Sin conexión: no se pudo llegar a Google Drive. Tus datos siguen en este dispositivo; probá cuando tengas internet.');
    case 'script-no-carga': return m('No se pudo cargar el inicio de sesión de Google. Revisá la conexión o si un bloqueador lo está frenando.');
    case 'popup-bloqueado': return m('El navegador bloqueó la ventana de Google. Tocá «Conectar Google Drive» de nuevo o permití las ventanas emergentes para Regu.');
    case 'cancelado': return m('Se cerró la ventana de Google antes de terminar. No se conectó nada.');
    case 'acceso-denegado': return m('No diste permiso a Regu para usar tu Drive. No se conectó nada.');
    case 'permiso-no-dado': return m('Falta tildar el permiso de Drive en la ventana de Google. Tocá «Conectar Google Drive» y dejalo tildado.', true);
    case 'token-vencido': return m('Se venció el acceso a Drive (dura cerca de una hora). Tocá «Conectar Google Drive» de nuevo.', true);
    case 'sin-permiso': return m('Google Drive no dejó hacer esto con el acceso actual. Tocá «Conectar Google Drive» de nuevo.', true);
    case 'sin-espacio': return m('Tu Google Drive no tiene espacio libre. Liberá lugar o usá «Descargar backup».');
    case 'muchos-pedidos': return m('Google Drive está recibiendo demasiados pedidos. Esperá un minuto y probá de nuevo.');
    case 'no-encontrado': return m('La copia ya no está en tu Drive (quizás se borró). Guardá una nueva con «Guardar en Drive».');
    case 'servidor': return m('Google Drive tuvo un problema. Probá de nuevo en un rato; tus datos siguen en este dispositivo.');
    default: return m('Algo falló con Google Drive. Probá de nuevo o usá «Descargar backup».');
  }
}
