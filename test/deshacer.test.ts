// «Deshacer» de la franja: vale solo mientras los datos sean los que dejó ese cambio.

import 'fake-indexeddb/auto';
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../src/datos/acciones.ts';
import { calendario, plan } from './ayuda.ts';
import * as store from '../src/app/store.ts';

const M = 'analisis-matematico-1';
const agregar = (d: Parameters<typeof A.agregarCursada>[0]) => A.agregarCursada(d, M, { ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando' });
const materias = () => store.obtenerEstado().datos!.materias.length;

before(async () => {
  (globalThis as Record<string, unknown>)['document'] = { addEventListener() {}, hidden: false };
  await store.iniciar({ ejemplo: false });
  store.crearPerfil(plan.id, calendario.id, 2026);
});

test('deshacer vuelve a como estaba antes y la franja se va', async () => {
  store.actualizarConDeshacer('Cargaste', agregar);
  assert.equal(store.obtenerEstado().deshacer?.texto, 'Cargaste');
  store.deshacer();
  assert.equal(materias(), 0);
  assert.equal(store.obtenerEstado().deshacer, undefined);
  await store.esperarGuardado();
});

test('cualquier cambio posterior quita la franja y deshacer ya no hace nada', () => {
  store.actualizarConDeshacer('Cargaste', agregar);
  store.guardarPrefs({ tema: 'oscuro' });
  assert.ok(store.obtenerEstado().deshacer, 'las preferencias no son datos');
  store.actualizar(d => A.agregarCursada(d, 'fisica-1', { ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando' }));
  assert.equal(store.obtenerEstado().deshacer, undefined);
  store.deshacer();
  assert.equal(materias(), 2);
});

test('cerrar la franja deja los datos; un cambio que no cambia nada no la abre', () => {
  store.actualizarConDeshacer('Nada', d => d);
  assert.equal(store.obtenerEstado().deshacer, undefined);
  store.actualizarConDeshacer('Borraste', d => A.borrarMateria(d, M));
  store.cerrarDeshacer();
  assert.equal(store.obtenerEstado().deshacer, undefined);
  assert.equal(materias(), 1);
});
