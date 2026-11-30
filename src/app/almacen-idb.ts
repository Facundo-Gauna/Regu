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

/** Para el service worker (avisos): lee datos, preferencias y el último aviso mostrado. null si no hay IndexedDB. */
export async function leerParaAvisos(): Promise<{ datos: DatosUsuario | null; prefs: Preferencias; ultimoNotificado: string | null } | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await abrir();
  try {
    const almacen = new AlmacenIdb(db);
    const [datos, prefs, avisos] = await Promise.all([
      almacen.cargarUsuario(),
      almacen.cargarPrefs(),
      pedir<EstadoAvisos | undefined>(db, 'readonly', t => t.get(CLAVE_AVISOS)),
    ]);
    return { datos, prefs, ultimoNotificado: avisos?.ultimoNotificado ?? null };
  } finally {
    db.close();
  }
}

/** Anota el último aviso mostrado, para no repetirlo. */
export async function anotarAvisoNotificado(id: string): Promise<void> {
  const db = await abrir();
  try {
    await pedir(db, 'readwrite', t => t.put({ ultimoNotificado: id } satisfies EstadoAvisos, CLAVE_AVISOS));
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
