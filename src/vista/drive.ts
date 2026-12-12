// Decisiones de la pantalla para la copia en Google Drive (sin red ni Google: se prueban en Node).
// Cargar desde Drive nunca reemplaza nada sin preguntar: el texto pasa por la misma validación (leerBackupTexto) y la
// misma confirmación que «Elegir archivo de backup».

import { copiaMuyGrande, type CopiaDrive, type RegistroDrive, type TipoErrorDrive } from '../datos/drive.ts';
import { fechaLocal } from '../datos/hoy.ts';
import { fechaCorta } from './formato.ts';

export type AccionDrive = 'conectar' | 'guardar' | 'cargar' | 'desconectar';

export function botonesDrive(e: { conectado: boolean; ocupado: boolean; enLinea: boolean }): { acciones: Array<{ accion: AccionDrive; habilitada: boolean }>; aviso: string | null } {
  const red = e.enLinea && !e.ocupado;
  // «Desconectar» anda siempre, incluso con un pedido en curso: si Google o Drive no contestan, es la salida
  const acciones: Array<{ accion: AccionDrive; habilitada: boolean }> = e.conectado
    ? [{ accion: 'guardar', habilitada: red }, { accion: 'cargar', habilitada: red }, { accion: 'desconectar', habilitada: true }]
    : e.ocupado
      ? [{ accion: 'conectar', habilitada: false }, { accion: 'desconectar', habilitada: true }]
      : [{ accion: 'conectar', habilitada: red }];
  return { acciones, aviso: e.enLinea ? null : 'Sin conexión: para usar Drive necesitás internet. Tus datos siguen en este dispositivo.' };
}

/** El token de Google dura cerca de una hora; se da por vencido un minuto antes para no cortar un pedido a la mitad. */
export function tokenVigente(expira: number | null, ahora: number): boolean {
  return expira !== null && expira - 60_000 > ahora;
}

export type ComparacionCopia = 'sin-copia' | 'sin-registro' | 'mas-nueva' | 'mas-vieja' | 'misma';

/**
 * Compara la copia de Drive con la última que este dispositivo guardó o cargó (`RegistroDrive`, fecha que devolvió
 * Drive). Nunca con `ultimoBackup`: también cambia al descargar o compartir un archivo, y es la hora del dispositivo.
 * Sin margen: cualquier cambio de fecha en Drive quiere decir que otro la guardó.
 */
export function compararCopia(copia: CopiaDrive | null, registro: RegistroDrive | undefined): ComparacionCopia {
  if (!copia) return 'sin-copia';
  const drive = Date.parse(copia.modificado);
  const propia = registro && registro.id === copia.id ? Date.parse(registro.modificado) : NaN;
  if (Number.isNaN(drive) || Number.isNaN(propia)) return 'sin-registro';
  if (drive === propia) return 'misma';
  return drive > propia ? 'mas-nueva' : 'mas-vieja';
}

export type MotivoPisar = 'sin-registro' | 'mas-nueva' | 'mas-vieja';

/**
 * Qué hace «Guardar en Drive». Tocar el botón ya es la decisión de guardar, así que crear la copia o actualizar la que
 * este dispositivo dejó ahí no se vuelve a preguntar. Si la copia cambió desde entonces (otro dispositivo guardó) o
 * este dispositivo no la conoce, se pregunta.
 */
export function decidirGuardado(copia: CopiaDrive | null, registro: RegistroDrive | undefined): { accion: 'crear' } | { accion: 'actualizar'; id: string } | { accion: 'confirmar'; id: string; motivo: MotivoPisar } {
  const c = compararCopia(copia, registro);
  if (!copia || c === 'sin-copia') return { accion: 'crear' };
  if (c === 'misma') return { accion: 'actualizar', id: copia.id };
  return { accion: 'confirmar', id: copia.id, motivo: c };
}

/** El aviso antes de reemplazar la copia de Drive. */
export function textoPisar(motivo: MotivoPisar): string {
  const historial = 'Si la reemplazás, la anterior queda un tiempo en el historial de versiones de Drive.';
  return motivo === 'sin-registro'
    ? `Ya hay una copia en tu Drive que este dispositivo no guardó ni cargó (quizás la guardaste desde otro). ${historial}`
    : `La copia de Drive cambió desde la última vez que este dispositivo la guardó o cargó (quizás la guardaste desde otro). ${historial}`;
}

/** La copia del mismo plan e ingreso; si no hay (por ejemplo en un celu nuevo), la más reciente de Regu. */
export function elegirCopiaParaCargar(copias: CopiaDrive[], clave: string): CopiaDrive | null {
  const ordenadas = [...copias].sort((a, b) => Date.parse(b.modificado) - Date.parse(a.modificado));
  return ordenadas.find(c => c.clave === clave) ?? ordenadas[0] ?? null;
}

export function fechaHora(iso: string): string {
  const d = new Date(iso);
  return `${fechaCorta(fechaLocal(d))} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Lo que se le dice antes de la confirmación de «Cargar desde Drive». */
export function textoComparacion(c: ComparacionCopia, modificado: string, registro: RegistroDrive | undefined): string {
  const drive = fechaHora(modificado);
  const propia = fechaHora(registro?.modificado ?? modificado);
  switch (c) {
    case 'mas-nueva':
      return `La copia de Drive (${drive}) es más nueva que la última que este dispositivo guardó o cargó (${propia}): quizás la guardaste desde otro.`;
    case 'mas-vieja':
      return `Ojo: la copia de Drive (${drive}) es más vieja que la última que este dispositivo guardó o cargó (${propia}). Si la cargás, perdés lo que guardaste después.`;
    case 'misma':
      return `La copia de Drive (${drive}) es la última que este dispositivo guardó o cargó. Si cambiaste algo después, cargarla lo deshace.`;
    default:
      return `La copia de Drive es del ${drive}. Este dispositivo todavía no guardó ni cargó esa copia: no se puede saber si es más nueva que tus datos.`;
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
    case 'google-no-responde': return m('Google no respondió a tiempo. Si quedó abierta la ventana de Google, cerrala y tocá «Conectar Google Drive» de nuevo.');
    case 'tiempo-agotado': return m('Google Drive tardó demasiado en responder. Revisá la conexión y probá de nuevo; tus datos siguen en este dispositivo.');
    case 'muy-grande': return m('La copia de Drive pesa más de 10 MB: no parece un backup de Regu, así que no se cargó.');
    default: return m('Algo falló con Google Drive. Probá de nuevo o usá «Descargar backup».');
  }
}

export const MENSAJE_SIN_COPIAS = 'No encontramos copias de Regu en este Drive.';

export interface OpcionCarga {
  id: string;
  /** Plan e ingreso, si se pudieron deducir de la clave o del nombre. */
  plan?: string;
  ingreso?: string;
  titulo: string;
  /** Fecha y hora de la última modificación en Drive. */
  fecha: string;
  cargable: boolean;
  aviso?: string;
}

const CLAVE = /^(.+)_ingreso-(\d{4})$/;

/** Las copias para elegir en la bienvenida (todas las de Regu), la más nueva primero. Una de más de 10 MB no se carga. */
export function opcionesParaCargar(copias: CopiaDrive[]): OpcionCarga[] {
  return [...copias]
    .sort((a, b) => Date.parse(b.modificado) - Date.parse(a.modificado))
    .map(c => {
      const m = CLAVE.exec(c.clave) ?? /^regu-respaldo_(.+?)_ingreso-(\d{4})_/.exec(c.nombre);
      const grande = copiaMuyGrande(c);
      return {
        id: c.id,
        ...(m ? { plan: m[1]!, ingreso: m[2]! } : {}),
        titulo: m ? `Plan ${m[1]} · Ingreso ${m[2]}` : c.nombre,
        fecha: fechaHora(c.modificado),
        cargable: !grande,
        ...(grande ? { aviso: 'Pesa más de 10 MB: no parece un backup de Regu, así que no se puede cargar.' } : {}),
      };
    });
}
