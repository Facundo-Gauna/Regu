// Persistencia local detrás de una interfaz: IndexedDB en la app (src/app/almacen-idb.ts), memoria en tests y en el modo ejemplo.
// Lo guardado usa el mismo sobre que el backup (con schemaVersion), así que siempre se puede migrar al cargar.

import type { DatosUsuario, Fecha } from '../motor/tipos.ts';
import type { Tema } from '../vista/temas.ts';
import type { Callada } from '../vista/evaluaciones-agenda.ts';
import { crearBackup, leerBackup, type BackupUsuario } from './backup.ts';
import type { RegistroDrive } from './drive.ts';

/** Preferencias de la app. No forman parte del backup. */
export interface Preferencias {
  /** La persona cerró la sugerencia de instalar la app. */
  instalacionDescartada?: boolean;
  /** Fecha y hora ISO de la última exportación de backup. */
  ultimoBackup?: string;
  /** Cada cuántos días recordar el backup (por defecto 14). */
  recordatorioBackupDias?: number;
  /** Fecha de "hoy" fijada a mano (para probar escenarios). null/ausente = fecha real. */
  fechaSimulada?: Fecha | null;
  /** Tema visual. «auto» sigue al sistema. */
  tema?: Tema;
  /** Accesos de carga rápida fijados en Inicio: una materia y, si tiene estructura, una de sus partes. */
  accesos?: { materiaId: string; parte?: string }[];
  /** Ya vio el recorrido de bienvenida (se puede volver a ver desde Más). */
  tutorialVisto?: boolean;
  /** Ids de los mensajes de Inicio que la persona cerró (los últimos 60). */
  mensajesDescartados?: string[];
  /** Último día (real) en que se abrió la app. */
  ultimaVisita?: Fecha;
  /**
   * La persona activó «Avisarme» (notificaciones con la app cerrada). El último aviso mostrado no va acá: lo anota el
   * service worker en su propia clave (src/app/almacen-idb.ts) para no pisar las preferencias que la app tiene abiertas.
   */
  avisosActivos?: boolean;
  /**
   * La copia de Google Drive que este dispositivo guardó o cargó por última vez (id y fecha que devolvió Drive). Aparte
   * de `ultimoBackup` (que también cambia al descargar o compartir): sirve para no pisar sin preguntar una copia que
   * guardó otro dispositivo. Ausente en las preferencias viejas.
   */
  copiaDrive?: RegistroDrive;
  /** Preguntas por una nota que se contestaron «Todavía no»: se callan unos días en este dispositivo. */
  notasCalladas?: Callada[];
}

export interface Almacen {
  /** null si todavía no hay datos. Lanza si lo guardado es ilegible. */
  cargarUsuario(): Promise<DatosUsuario | null>;
  guardarUsuario(datos: DatosUsuario): Promise<void>;
  borrarUsuario(): Promise<void>;
  cargarPrefs(): Promise<Preferencias>;
  guardarPrefs(prefs: Preferencias): Promise<void>;
  /** true si los datos sobreviven a cerrar la app. Falso en memoria o si el navegador bloquea el almacenamiento. */
  readonly persistente: boolean;
}

/** Lee lo guardado (un sobre de backup) y lo valida. */
export function desempaquetar(guardado: unknown): DatosUsuario {
  const r = leerBackup(guardado);
  if (!r.ok) throw new Error(`Los datos guardados no se pueden leer: ${r.errores.join('; ')}`);
  return r.datos;
}

export function empaquetar(datos: DatosUsuario): BackupUsuario {
  return crearBackup(datos);
}

export class AlmacenMemoria implements Almacen {
  readonly persistente = false;
  private usuario: BackupUsuario | null = null;
  private prefs: Preferencias = {};

  constructor(inicial?: DatosUsuario) {
    if (inicial) this.usuario = empaquetar(inicial);
  }

  async cargarUsuario(): Promise<DatosUsuario | null> {
    return this.usuario ? desempaquetar(structuredClone(this.usuario)) : null;
  }

  async guardarUsuario(datos: DatosUsuario): Promise<void> {
    this.usuario = empaquetar(datos);
  }

  async borrarUsuario(): Promise<void> {
    this.usuario = null;
  }

  async cargarPrefs(): Promise<Preferencias> {
    return structuredClone(this.prefs);
  }

  async guardarPrefs(prefs: Preferencias): Promise<void> {
    this.prefs = structuredClone(prefs);
  }
}
