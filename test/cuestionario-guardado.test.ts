import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { borrarCuestionario, guardarRonda, leerRespondidas, leerRonda, marcarRespondidas } from '../src/app/cuestionario-guardado.ts';
import { datosEjemplo } from '../src/datos/ejemplo.ts';

const guardado = new Map<string, string>();
let roto = false;
const tocar = () => { if (roto) throw new Error('modo privado'); };
(globalThis as Record<string, unknown>)['localStorage'] = {
  getItem: (k: string) => { tocar(); return guardado.get(k) ?? null; },
  setItem: (k: string, v: string) => { tocar(); guardado.set(k, v); },
  removeItem: (k: string) => { tocar(); guardado.delete(k); },
};
(globalThis as Record<string, unknown>)['document'] = { addEventListener() {}, hidden: false };

test('las contestadas y la ronda a medias quedan en este dispositivo, sin repetidos', () => {
  borrarCuestionario();
  marcarRespondidas(['a', 'b']);
  marcarRespondidas(['b', 'c']);
  assert.deepEqual([...leerRespondidas()], ['a', 'b', 'c']);
  guardarRonda({ q: { opcion: 'No sé' } });
  assert.deepEqual(leerRonda(), { q: { opcion: 'No sé' } });
  guardarRonda({});
  assert.deepEqual(leerRonda(), {});
});

test('con basura o sin almacenamiento no se rompe; en la sesión no se vuelve a preguntar', () => {
  borrarCuestionario();
  for (const k of ['regu.contanos.respondidas', 'regu.contanos.ronda']) guardado.set(k, '{roto');
  assert.deepEqual([...leerRespondidas()], []);
  assert.deepEqual(leerRonda(), {});
  guardado.set('regu.contanos.respondidas', '{"a":1}');
  assert.deepEqual([...leerRespondidas()], []);
  roto = true;
  marcarRespondidas(['x']);
  guardarRonda({ q: {} });
  assert.deepEqual([...leerRespondidas()], ['x']);
  borrarCuestionario();
  assert.deepEqual([...leerRespondidas()], []);
  roto = false;
});

test('no viajan con los datos, y «borrar todo» las borra', async () => {
  const store = await import('../src/app/store.ts');
  await store.iniciar({ ejemplo: false });
  store.reemplazarDatos(datosEjemplo());
  marcarRespondidas(['p/m/cuatrimestre']);
  guardarRonda({ q: { detalle: 'algo' } });
  assert.ok(!JSON.stringify(store.obtenerEstado().datos).includes('p/m/cuatrimestre'));
  await store.borrarTodo();
  assert.deepEqual([...leerRespondidas()], []);
  assert.deepEqual(leerRonda(), {});
  assert.equal(guardado.size, 0);
});
