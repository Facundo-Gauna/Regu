// Almacén real: IndexedDB. Si el navegador lo bloquea (ventana privada, datos del sitio deshabilitados), se cae a memoria
// y la app avisa que hay que usar el backup.

import type { DatosUsuario } from '../motor/tipos.ts';
import { AlmacenMemoria, desempaquetar, empaquetar, type Almacen, type Preferencias } from '../datos/almacen.ts';

const BASE = 'regu';
const TABLA = 'kv';
const CLAVE_USUARIO = 'usuario';
const CLAVE_PREFS = 'prefs';
/** Lo que anota el service worker de los avisos. Clave aparte: así nunca escribe sobre las preferencias de la app. */
const CLAVE_AVISOS = 'avisos';

interface EstadoAvisos {
  notificados?: string[];
  /** Formato anterior: solo el último. Se sigue leyendo. */
  ultimoNotificado?: string;
}

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolver, rechazar) => {
    const pedido = indexedDB.open(BASE, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(TABLA);
    pedido.onsuccess = () => {
      const db = pedido.result;
      // Si otra pestaña necesita actualizar el esquema, esta suelta su conexión en lugar de bloquearla.
      db.onversionchange = () => db.close();
      resolver(db);
    };
    pedido.onerror = () => rechazar(pedido.error ?? new Error('No se pudo abrir IndexedDB'));
    pedido.onblocked = () => rechazar(new Error('IndexedDB bloqueada'));
  });
}

/**
 * Una operación en su propia transacción, creada en el mismo instante en que se llama (sin esperar nada antes).
 * store.ts depende de esto: lanza las escrituras sin esperar a la anterior y confía en que IndexedDB aplica las
 * transacciones de escritura sobre la misma tabla en el orden en que se crearon. No agregar awaits antes de transaction().
 */
function pedir<T>(db: IDBDatabase, modo: IDBTransactionMode, accion: (t: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolver, rechazar) => {
    const tx = db.transaction(TABLA, modo);
    const req = accion(tx.objectStore(TABLA));
    tx.oncomplete = () => resolver(req.result);
    tx.onerror = () => rechazar(tx.error ?? new Error('Error de IndexedDB'));
    tx.onabort = () => rechazar(tx.error ?? new Error('Transacción abortada'));
  });
}

class AlmacenIdb implements Almacen {
  readonly persistente = true;
  private readonly db: IDBDatabase;

  constructor(db: IDBDatabase) {
    this.db = db;
  }

  async cargarUsuario(): Promise<DatosUsuario | null> {
    const guardado = await pedir<unknown>(this.db, 'readonly', t => t.get(CLAVE_USUARIO));
    return guardado === undefined ? null : desempaquetar(guardado);
  }

  async guardarUsuario(datos: DatosUsuario): Promise<void> {
    await pedir(this.db, 'readwrite', t => t.put(empaquetar(datos), CLAVE_USUARIO));
  }

  async borrarUsuario(): Promise<void> {
    await pedir(this.db, 'readwrite', t => t.delete(CLAVE_USUARIO));
  }

  async cargarPrefs(): Promise<Preferencias> {
    const p = await pedir<Preferencias | undefined>(this.db, 'readonly', t => t.get(CLAVE_PREFS));
    return p ?? {};
  }

  async guardarPrefs(prefs: Preferencias): Promise<void> {
    await pedir(this.db, 'readwrite', t => t.put(prefs, CLAVE_PREFS));
  }
}

const MAX_NOTIFICADOS = 30;

function notificadosDe(a: EstadoAvisos | undefined): string[] {
  return a?.notificados ?? (a?.ultimoNotificado ? [a.ultimoNotificado] : []);
}

/** Para el service worker (avisos): lee datos, preferencias y los avisos ya mostrados. null si no hay IndexedDB. */
export async function leerParaAvisos(): Promise<{ datos: DatosUsuario | null; prefs: Preferencias; notificados: string[] } | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await abrir();
  try {
    const almacen = new AlmacenIdb(db);
    const [datos, prefs, avisos] = await Promise.all([
      almacen.cargarUsuario(),
      almacen.cargarPrefs(),
      pedir<EstadoAvisos | undefined>(db, 'readonly', t => t.get(CLAVE_AVISOS)),
    ]);
    return { datos, prefs, notificados: notificadosDe(avisos) };
  } finally {
    db.close();
  }
}

/** Anota un aviso mostrado, para no repetirlo (se guardan los últimos 30). Solo lo escribe el service worker. */
export async function anotarAvisoNotificado(id: string): Promise<void> {
  const db = await abrir();
  try {
    const previos = notificadosDe(await pedir<EstadoAvisos | undefined>(db, 'readonly', t => t.get(CLAVE_AVISOS))).filter(x => x !== id);
    const nuevo: EstadoAvisos = { notificados: [...previos, id].slice(-MAX_NOTIFICADOS) };
    await pedir(db, 'readwrite', t => t.put(nuevo, CLAVE_AVISOS));
  } finally {
    db.close();
  }
}

export async function crearAlmacen(): Promise<Almacen> {
  try {
    if (typeof indexedDB === 'undefined') throw new Error('Sin IndexedDB');
    return new AlmacenIdb(await abrir());
  } catch {
    return new AlmacenMemoria();
  }
}
