// Persistencia real: el almacén de IndexedDB y el store, con fake-indexeddb. "Recargar" = importar una instancia nueva del store
// (los datos quedan en IndexedDB, como en el navegador).

import 'fake-indexeddb/auto';
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../src/datos/acciones.ts';
import { datosEjemplo } from '../src/datos/ejemplo.ts';
import { calendario, plan } from './ayuda.ts';

type Store = typeof import('../src/app/store.ts');
let n = 0;
/** Una "recarga de la app": instancia nueva del módulo, mismo IndexedDB. */
const recargar = async (opciones = { ejemplo: false }): Promise<Store> => {
  const store = (await import(`../src/app/store.ts?recarga=${++n}`)) as Store;
  await store.iniciar(opciones);
  return store;
};

before(() => {
  // El store registra un listener de visibilidad: en Node no hay document.
  (globalThis as Record<string, unknown>)['document'] = { addEventListener() {}, hidden: false };
});

/** Vacía la base sin borrarla (borrarla esperaría a que se cierren las conexiones de las otras "recargas"). */
const borrarBase = () =>
  new Promise<void>((ok, mal) => {
    const r = indexedDB.open('regu', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onerror = () => mal(r.error);
    r.onsuccess = () => {
      const db = r.result;
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').clear();
      tx.oncomplete = () => {
        db.close();
        ok();
      };
      tx.onerror = () => mal(tx.error);
    };
  });

test('primer uso: sin datos, con almacenamiento persistente', async () => {
  await borrarBase();
  const s = await recargar();
  const e = s.obtenerEstado();
  assert.equal(e.cargando, false);
  assert.equal(e.datos, null);
  assert.equal(e.persistente, true);
  assert.equal(e.modo, 'normal');
});

test('crear perfil, cargar cursada, final y preferencias: todo sobrevive a una recarga', async () => {
  const s = await recargar();
  s.crearPerfil(plan.id, calendario.id, 2026);
  s.actualizar(d => A.agregarCursada(d, 'analisis-matematico-1', { ciclo: 2026, cuatrimestre: '1C', resultado: 'regular', fechaResultado: '2026-07-03' }));
  s.actualizar(d => A.agregarFinal(d, 'analisis-matematico-1', { fecha: '2026-07-22', resultado: 'insuficiente', nota: 4 }));
  s.actualizar(d => A.elegirElectiva(d, { electivaId: 'testing-software', paqueteId: 'electivas-nivel-3', horas: 48 }));
  s.guardarPrefs({ tema: 'oscuro', fechaSimulada: '2026-12-01' });
  await s.esperarGuardado();
  const antes = structuredClone(s.obtenerEstado().datos);

  const recargada = await recargar();
  const e = recargada.obtenerEstado();
  assert.deepEqual(e.datos, antes);
  assert.equal(e.datos!.materias[0]!.finales[0]!.nota, 4);
  assert.deepEqual(e.prefs, { tema: 'oscuro', fechaSimulada: '2026-12-01' });
});

test('los cambios se guardan en orden aunque se disparen seguidos', async () => {
  const s = await recargar();
  for (let i = 1; i <= 20; i++) s.actualizar(d => A.fijarAnioIngreso(d, 2000 + i));
  await s.esperarGuardado();
  assert.equal((await recargar()).obtenerEstado().datos!.perfil.anioIngreso, 2020);
});

/**
 * Simula que la página se cierra (o se recarga) en este instante: lo que la página vieja no haya empezado a escribir ya no
 * se escribe (sus conexiones a IndexedDB no aceptan transacciones nuevas). Lo ya empezado termina, como en el navegador.
 * Devuelve la función que deshace la simulación.
 */
function cerrarPagina(): () => void {
  const proto = IDBDatabase.prototype;
  const original = proto.transaction;
  const nuevas = new WeakSet<IDBDatabase>();
  const abrir = indexedDB.open.bind(indexedDB);
  // Solo las conexiones que se abran después del cierre (la página recargada) pueden escribir.
  indexedDB.open = ((...args: Parameters<IDBFactory['open']>) => {
    const r = abrir(...args);
    r.addEventListener('success', () => nuevas.add(r.result));
    return r;
  }) as IDBFactory['open'];
  proto.transaction = function (this: IDBDatabase, ...args: Parameters<IDBDatabase['transaction']>) {
    if (!nuevas.has(this)) throw new DOMException('La página se cerró', 'InvalidStateError');
    return original.apply(this, args);
  } as IDBDatabase['transaction'];
  return () => {
    proto.transaction = original;
    indexedDB.open = abrir;
  };
}

test('un cambio hecho justo antes de cerrar o recargar la app no se pierde', async () => {
  const s = await recargar();
  await s.esperarGuardado();
  s.actualizar(d => A.fijarAnioIngreso(d, 2031));
  s.actualizar(d => A.fijarAnioIngreso(d, 2032)); // un segundo cambio mientras el primero se escribe
  s.guardarPrefs({ tema: 'violeta' });
  const reabrir = cerrarPagina(); // se cierra enseguida, sin esperar el guardado
  try {
    const e = (await recargar()).obtenerEstado();
    assert.equal(e.datos!.perfil.anioIngreso, 2032);
    assert.equal(e.prefs.tema, 'violeta');
  } finally {
    reabrir();
  }
});

test('si una escritura falla se avisa sin promesas sin atender, y el aviso se va con la siguiente que funciona', async () => {
  const s = await recargar();
  await s.esperarGuardado();
  const sinAtender: unknown[] = [];
  const anotar = (e: unknown) => void sinAtender.push(e);
  process.on('unhandledRejection', anotar);
  const reabrir = cerrarPagina(); // las escrituras de esta página fallan
  try {
    s.actualizar(d => A.fijarAnioIngreso(d, 2040));
    s.guardarPrefs({ tema: 'oscuro' });
    await s.esperarGuardado();
    assert.match(s.obtenerEstado().errorGuardado ?? '', /La página se cerró/);
  } finally {
    reabrir();
  }
  s.actualizar(d => A.fijarAnioIngreso(d, 2041));
  await s.esperarGuardado();
  await new Promise(r => setImmediate(r));
  process.off('unhandledRejection', anotar);
  assert.equal(s.obtenerEstado().errorGuardado, undefined);
  assert.deepEqual(sinAtender, []);
  assert.equal((await recargar()).obtenerEstado().datos!.perfil.anioIngreso, 2041);
});

test('el modo ejemplo nunca toca lo guardado', async () => {
  const real = await recargar();
  await real.esperarGuardado();
  const guardado = structuredClone(real.obtenerEstado().datos);

  const ej = await recargar({ ejemplo: true });
  assert.equal(ej.obtenerEstado().modo, 'ejemplo');
  assert.equal(ej.obtenerEstado().datos!.perfil.anioIngreso, 2024);
  ej.actualizar(d => A.borrarMateria(d, 'analisis-matematico-1'));
  ej.actualizar(d => A.fijarAnioIngreso(d, 1999));
  await ej.esperarGuardado();

  assert.deepEqual((await recargar()).obtenerEstado().datos, guardado);
});

test('entrar y salir del modo ejemplo desde la app', async () => {
  const s = await recargar();
  const guardado = structuredClone(s.obtenerEstado().datos);
  s.entrarModoEjemplo();
  assert.equal(s.obtenerEstado().modo, 'ejemplo');
  s.actualizar(d => A.fijarAnioIngreso(d, 1999));
  await s.esperarGuardado();
  await s.salirModoEjemplo();
  assert.equal(s.obtenerEstado().modo, 'normal');
  assert.deepEqual(s.obtenerEstado().datos, guardado);
  assert.deepEqual((await recargar()).obtenerEstado().datos, guardado);
});

test('salir del modo ejemplo abierto directamente (?ejemplo=1) carga los datos reales guardados', async () => {
  const real = await recargar();
  const guardado = structuredClone(real.obtenerEstado().datos);
  assert.ok(guardado);
  const ej = await recargar({ ejemplo: true }); // nunca abrió el almacén real
  assert.equal(ej.obtenerEstado().datos!.perfil.anioIngreso, 2024);
  await ej.salirModoEjemplo();
  assert.equal(ej.obtenerEstado().modo, 'normal');
  assert.deepEqual(ej.obtenerEstado().datos, guardado);
  assert.equal(ej.obtenerEstado().persistente, true);
});

test('datos guardados ilegibles: se avisa y NO se pisan', async () => {
  // Se corrompe lo guardado directamente en IndexedDB
  const db = await new Promise<IDBDatabase>((ok, mal) => {
    const r = indexedDB.open('regu', 1);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
  const basura = { app: 'regu', schemaVersion: 99, datos: 'roto' };
  await new Promise<void>(ok => {
    const tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(basura, 'usuario');
    tx.oncomplete = () => ok();
  });
  const s = await recargar();
  const e = s.obtenerEstado();
  assert.equal(e.cargando, false);
  assert.equal(e.datos, null);
  assert.match(e.errorCarga ?? '', /no se pueden leer/);
  // Lo guardado sigue igual (no se reemplazó por datos vacíos)
  const leido = await new Promise<unknown>(ok => {
    const r = db.transaction('kv').objectStore('kv').get('usuario');
    r.onsuccess = () => ok(r.result);
  });
  assert.deepEqual(leido, basura);
  db.close();
});

test('borrar todo: se borra también del almacenamiento', async () => {
  await borrarBase();
  const s = await recargar();
  s.reemplazarDatos(datosEjemplo());
  await s.esperarGuardado();
  assert.ok((await recargar()).obtenerEstado().datos);
  const t = await recargar();
  await t.borrarTodo();
  assert.equal(t.obtenerEstado().datos, null);
  assert.equal((await recargar()).obtenerEstado().datos, null);
});

test('borrar todo con un cambio en curso no resucita los datos', async () => {
  const s = await recargar();
  s.crearPerfil(plan.id, calendario.id, 2026);
  s.actualizar(d => A.fijarAnioIngreso(d, 2050)); // en curso al pedir borrar
  const borrado = s.borrarTodo();
  s.actualizar(d => A.fijarAnioIngreso(d, 2051)); // mientras borrarTodo espera la cola
  await borrado;
  await s.esperarGuardado();
  assert.equal(s.obtenerEstado().datos, null);
  assert.equal((await recargar()).obtenerEstado().datos, null);
});

/** Espera (con tope) a que se cumpla algo que llega por el canal entre pestañas. */
const hasta = async (cond: () => boolean, que: string) => {
  for (let i = 0; i < 100; i++) {
    if (cond()) return;
    await new Promise(r => setTimeout(r, 20));
  }
  assert.fail(`no se cumplió: ${que}`);
};

test('dos pestañas: lo que guarda una lo ve la otra, y una edición posterior de la otra no pisa lo primero', async () => {
  await borrarBase();
  const a = await recargar();
  const b = await recargar();
  a.crearPerfil(plan.id, calendario.id, 2026);
  await a.esperarGuardado();
  await hasta(() => b.obtenerEstado().datos !== null, 'la otra pestaña ve el perfil nuevo');
  a.actualizar(d => A.fijarAnioIngreso(d, 2030));
  await a.esperarGuardado();
  await hasta(() => b.obtenerEstado().datos?.perfil.anioIngreso === 2030, 'la otra pestaña ve el año 2030');
  // B edita otra cosa a partir de lo que ya vio de A: nada de A se pierde.
  b.guardarPrefs({ tema: 'oscuro' });
  b.actualizar(d => A.agregarCursada(d, 'analisis-matematico-1', { ciclo: 2026, cuatrimestre: '1C', resultado: 'regular', fechaResultado: '2026-07-03' }));
  await b.esperarGuardado();
  const c = await recargar();
  assert.equal(c.obtenerEstado().datos?.perfil.anioIngreso, 2030);
  assert.equal(c.obtenerEstado().datos?.materias.find(m => m.materiaId === 'analisis-matematico-1')?.cursadas.length, 1);
  assert.equal(c.obtenerEstado().prefs.tema, 'oscuro');
  await hasta(() => a.obtenerEstado().prefs.tema === 'oscuro', 'A ve las preferencias de B');
});

test('dos pestañas: borrar todo en una vacía la otra', async () => {
  await borrarBase(); // no depende de lo que dejó el test anterior
  const a = await recargar();
  const b = await recargar();
  a.crearPerfil(plan.id, calendario.id, 2026);
  await a.esperarGuardado();
  await hasta(() => b.obtenerEstado().datos !== null, 'B ve el perfil');
  await a.borrarTodo();
  await hasta(() => b.obtenerEstado().datos === null, 'B ve que se borró todo');
});

test('dos pestañas: la que salió del modo ejemplo ve lo que guarda la otra', async () => {
  await borrarBase();
  const a = await recargar({ ejemplo: true });
  await a.salirModoEjemplo();
  const b = await recargar();
  b.crearPerfil(plan.id, calendario.id, 2026);
  await b.esperarGuardado();
  b.actualizar(d => A.fijarAnioIngreso(d, 2031));
  await b.esperarGuardado();
  await hasta(() => a.obtenerEstado().datos?.perfil.anioIngreso === 2031, 'A ve el cambio de B');
});

test('dos pestañas: el modo ejemplo no recibe ni manda cambios', async () => {
  const a = await recargar();
  const b = await recargar();
  b.crearPerfil(plan.id, calendario.id, 2026);
  await b.esperarGuardado();
  a.entrarModoEjemplo();
  const ejemplo = a.obtenerEstado().datos;
  b.actualizar(d => A.fijarAnioIngreso(d, 2033));
  await b.esperarGuardado();
  await new Promise(r => setTimeout(r, 150));
  assert.equal(a.obtenerEstado().datos, ejemplo);
  a.actualizar(d => A.fijarAnioIngreso(d, 1999));
  await a.esperarGuardado();
  await new Promise(r => setTimeout(r, 100));
  assert.equal(b.obtenerEstado().datos?.perfil.anioIngreso, 2033);
});

/**
 * Demora el final de las lecturas (transacciones readonly) hasta que se suelte la puerta. Sirve para que un aviso de otra
 * pestaña llegue mientras esta todavía carga. Devuelve cuántas lecturas se demoraron, la puerta y cómo deshacerlo.
 */
const demorarLecturas = () => {
  const proto = IDBDatabase.prototype as unknown as { transaction: (...a: unknown[]) => IDBTransaction };
  const original = proto.transaction;
  let soltar!: () => void;
  const puerta = new Promise<void>(r => (soltar = r));
  const estado = { demoradas: 0, activo: true };
  proto.transaction = function (this: IDBDatabase, ...args: unknown[]) {
    const tx = original.apply(this, args);
    if (estado.activo && args[1] !== 'readwrite') {
      estado.demoradas++;
      let alTerminar: ((ev: Event) => void) | null = null;
      // El getter devuelve null para que IndexedDB no llame al manejador por su cuenta: lo llama la puerta.
      Object.defineProperty(tx, 'oncomplete', { configurable: true, get: () => null, set: f => (alTerminar = f) });
      tx.addEventListener('complete', ev => void puerta.then(() => alTerminar?.call(tx, ev)));
    }
    return tx;
  };
  return {
    estado,
    soltar: () => {
      estado.activo = false;
      soltar();
    },
    deshacer: () => {
      estado.activo = false;
      soltar();
      proto.transaction = original;
    },
  };
};

test('dos pestañas: un aviso que llega mientras la otra todavía carga no se pierde', async () => {
  await borrarBase();
  const b = await recargar();
  b.crearPerfil(plan.id, calendario.id, 2026);
  await b.esperarGuardado();
  const demora = demorarLecturas();
  try {
    const a = (await import(`../src/app/store.ts?recarga=${++n}`)) as Store;
    const carga = a.iniciar({ ejemplo: false });
    await hasta(() => demora.estado.demoradas >= 2, 'A empezó a leer');
    // A ya leyó el perfil de 2026 pero todavía no terminó de cargar: B guarda y avisa
    b.actualizar(d => A.fijarAnioIngreso(d, 2040));
    await b.esperarGuardado();
    await new Promise(r => setTimeout(r, 60)); // el aviso llega a A mientras carga
    demora.soltar();
    await carga;
    await hasta(() => a.obtenerEstado().datos?.perfil.anioIngreso === 2040, 'A ve el cambio que B guardó mientras A cargaba');
  } finally {
    demora.deshacer();
  }
});

test('dos pestañas: si no se puede leer lo que guardó la otra, se avisa en pantalla', async () => {
  await borrarBase();
  const a = await recargar();
  const b = await recargar();
  b.crearPerfil(plan.id, calendario.id, 2026);
  await b.esperarGuardado();
  await hasta(() => a.obtenerEstado().datos !== null, 'A ve el perfil');
  assert.equal(a.obtenerEstado().errorOtraPestania, undefined);
  const proto = IDBObjectStore.prototype as unknown as { get: (...x: unknown[]) => IDBRequest };
  const get = proto.get;
  proto.get = () => {
    throw new Error('lectura rota');
  };
  try {
    b.actualizar(d => A.fijarAnioIngreso(d, 2041));
    await b.esperarGuardado();
    await hasta(() => a.obtenerEstado().errorOtraPestania !== undefined, 'A avisa que no pudo leer');
    assert.match(a.obtenerEstado().errorOtraPestania!, /lectura rota/);
  } finally {
    proto.get = get;
  }
  // Cuando vuelve a poder leer, el aviso se va
  b.actualizar(d => A.fijarAnioIngreso(d, 2042));
  await b.esperarGuardado();
  await hasta(() => a.obtenerEstado().datos?.perfil.anioIngreso === 2042, 'A vuelve a leer');
  assert.equal(a.obtenerEstado().errorOtraPestania, undefined);
});

test('un error al guardar las preferencias se avisa, y se va con el próximo guardado bueno', async () => {
  await borrarBase();
  const s = await recargar();
  s.crearPerfil(plan.id, calendario.id, 2026);
  await s.esperarGuardado();
  const proto = IDBObjectStore.prototype as unknown as { put: (...x: unknown[]) => IDBRequest };
  const put = proto.put;
  proto.put = function (this: IDBObjectStore, ...args: unknown[]) {
    if (args[1] === 'prefs') throw new Error('sin espacio');
    return put.apply(this, args);
  };
  try {
    s.guardarPrefs({ tema: 'oscuro' });
    await s.esperarGuardado();
    assert.match(s.obtenerEstado().errorGuardado ?? '', /sin espacio/);
  } finally {
    proto.put = put;
  }
  s.guardarPrefs({ tema: 'claro' });
  await s.esperarGuardado();
  assert.equal(s.obtenerEstado().errorGuardado, undefined);
});

test('dos pestañas: un aviso que llega mientras se sale del modo ejemplo tampoco se pierde', async () => {
  await borrarBase();
  const b = await recargar();
  b.crearPerfil(plan.id, calendario.id, 2026);
  await b.esperarGuardado();
  const a = await recargar({ ejemplo: true });
  const demora = demorarLecturas();
  try {
    const salida = a.salirModoEjemplo();
    await hasta(() => demora.estado.demoradas >= 2, 'A empezó a leer lo guardado');
    b.actualizar(d => A.fijarAnioIngreso(d, 2043));
    await b.esperarGuardado();
    await new Promise(r => setTimeout(r, 60));
    demora.soltar();
    await salida;
    await hasta(() => a.obtenerEstado().datos?.perfil.anioIngreso === 2043, 'A ve el cambio de B');
  } finally {
    demora.deshacer();
  }
});
