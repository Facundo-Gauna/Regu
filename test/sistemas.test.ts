// Sistemas de notas: genéricos listos para usar y propios para reutilizar en otras materias.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../src/datos/acciones.ts';
import { crearBackup, leerBackup } from '../src/datos/backup.ts';
import { SISTEMAS_GENERICOS, describirCriterio, sistemaDeCursada } from '../src/vista/sistemas.ts';
import { seguimientoCursada } from '../src/vista/seguimiento.ts';
import { resumenCursada } from '../src/vista/resumen-cursada.ts';
import { plan, usuario } from './ayuda.ts';

const ID = 'analisis-matematico-1';
let n = 0;
const nuevoId = () => `id-${++n}`;
const base = () => A.guardarEvaluacion(
  A.agregarCursada(usuario([]), ID, { ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando' }),
  ID, '2026-1C', { id: 'p1', nombre: 'parcial 1', tipo: 'parcial', nota: 9 },
);
const cursadaDe = (d: ReturnType<typeof usuario>, id = ID) => d.materias.find(m => m.materiaId === id)!.cursadas[0]!;

test('genéricos: cada uno dice qué pide y tiene al menos dos evaluaciones', () => {
  assert.ok(SISTEMAS_GENERICOS.length >= 4);
  for (const s of SISTEMAS_GENERICOS) {
    assert.ok(s.evaluaciones.length >= 2, s.id);
    assert.match(describirCriterio(s.criterio), /^Promoción: .+ · Regular: .+$/);
  }
  assert.equal(describirCriterio(SISTEMAS_GENERICOS[0]!.criterio), 'Promoción: 8 en cada nota · Regular: 6 en cada nota');
});

test('usar un sistema: arma las notas vacías, conserva la que ya estaba y fija cómo se aprueba', () => {
  const d = A.usarSistemaNotas(base(), ID, '2026-1C', SISTEMAS_GENERICOS[0]!, nuevoId);
  const c = cursadaDe(d);
  assert.deepEqual(c.evaluaciones!.map(e => [e.nombre, e.nota]), [['parcial 1', 9], ['Parcial 2', null]]);
  assert.deepEqual(c.criterio, SISTEMAS_GENERICOS[0]!.criterio);
  assert.equal(c.estructura, undefined);
  // Las cuentas usan el criterio del sistema
  assert.deepEqual(seguimientoCursada(c).umbrales, { promocion: 8, regular: 6 });
});

test('guardar un sistema propio con partes y usarlo en otra materia', () => {
  let d = A.usarSistemaNotas(base(), ID, '2026-1C', SISTEMAS_GENERICOS[0]!, nuevoId);
  d = A.guardarEstructura(d, ID, '2026-1C', { partes: [{ id: 'pa', nombre: 'Teoría', peso: 2 }, { id: 'pb', nombre: 'Práctica', peso: 1 }] },
    cursadaDe(d).evaluaciones!.map((e, i) => ({ ...e, parte: i === 0 ? 'pa' : 'pb', peso: 100 })));
  const propio = sistemaDeCursada(cursadaDe(d), '  Mi sistema  ', 'mio-1')!;
  assert.equal(propio.nombre, 'Mi sistema');
  assert.deepEqual(propio.partes, [{ nombre: 'Teoría', peso: 2 }, { nombre: 'Práctica', peso: 1 }]);
  assert.deepEqual(propio.evaluaciones.map(e => [e.nombre, e.parte, e.peso]), [['parcial 1', 0, 100], ['Parcial 2', 1, 100]]);
  d = A.guardarSistemaNotas(d, propio);
  assert.equal(d.sistemasNotas?.length, 1);

  // Otra materia
  const OTRA = 'algebra-geometria-analitica';
  d = A.agregarCursada(d, OTRA, { ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando' });
  d = A.usarSistemaNotas(d, OTRA, '2026-1C', d.sistemasNotas![0]!, nuevoId);
  const c = cursadaDe(d, OTRA);
  assert.deepEqual(c.estructura!.partes.map(p => [p.nombre, p.peso]), [['Teoría', 2], ['Práctica', 1]]);
  assert.deepEqual(c.evaluaciones!.map(e => [e.nombre, e.nota, c.estructura!.partes.find(p => p.id === e.parte)?.nombre]), [['parcial 1', null, 'Teoría'], ['Parcial 2', null, 'Práctica']]);
  // Sin criterio no hay sistema que guardar
  assert.equal(sistemaDeCursada({ ...c, criterio: undefined }, 'x', 'y'), null);

  // Quitar el último deja los datos sin la lista
  assert.equal(A.quitarSistemaNotas(d, 'mio-1').sistemasNotas, undefined);
});

test('backup: los sistemas propios se exportan e importan; uno roto se descarta sin hacer fallar', () => {
  const d = A.guardarSistemaNotas(usuario([]), { ...SISTEMAS_GENERICOS[1]!, id: 'mio', nombre: 'Mío' });
  const b = crearBackup(d);
  assert.equal(b.schemaVersion, 2);
  const r = leerBackup(JSON.parse(JSON.stringify(b)), plan);
  assert.ok(r.ok);
  assert.deepEqual(r.datos.sistemasNotas, d.sistemasNotas);
  const roto = JSON.parse(JSON.stringify(b));
  roto.datos.sistemasNotas.push({ id: 'x', nombre: 'Sin criterio', evaluaciones: [] });
  const r2 = leerBackup(roto, plan);
  assert.ok(r2.ok);
  assert.equal(r2.datos.sistemasNotas?.length, 1);
});

test('usar un sistema en una lista: una nota que ya había no ocupa el lugar de una que falta', () => {
  const vieja = A.guardarEvaluacion(base(), ID, '2026-1C', { id: 'v', nombre: 'TP viejo', tipo: 'tp', nota: 9 });
  const c = cursadaDe(A.usarSistemaNotas(vieja, ID, '2026-1C', SISTEMAS_GENERICOS[0]!, nuevoId));
  assert.equal(c.criterio!.instancias, 3);
  const estados = (x: typeof c) => { const v = resumenCursada(x, undefined, ID).veredicto!; return [v.promocion?.estado, v.regular?.estado]; };
  assert.deepEqual(estados(c), ['pendiente', 'pendiente'], 'falta el Parcial 2');
  assert.deepEqual(estados({ ...c, evaluaciones: c.evaluaciones!.map(e => ({ ...e, nota: 9 })) }), ['cumple', 'cumple']);
  // Volver a usarlo no suma de nuevo, y el sistema no cambia
  const dosVeces = A.usarSistemaNotas(A.usarSistemaNotas(vieja, ID, '2026-1C', SISTEMAS_GENERICOS[0]!, nuevoId), ID, '2026-1C', SISTEMAS_GENERICOS[0]!, nuevoId);
  assert.equal(cursadaDe(dosVeces).criterio!.instancias, 3);
  assert.equal(SISTEMAS_GENERICOS[0]!.criterio.instancias, 2);
});

test('usar un sistema en una lista: un recuperatorio o una conceptual que ya había no piden una nota más', () => {
  let d = A.guardarEvaluacion(base(), ID, '2026-1C', { id: 'r', nombre: 'Recu', tipo: 'recuperatorio', nota: 8, reemplazaA: 'p1' });
  d = A.guardarEvaluacion(d, ID, '2026-1C', { id: 'l', nombre: 'Lab', tipo: 'tp', nota: null, conceptual: true, resultado: 'aprobado' });
  assert.equal(cursadaDe(A.usarSistemaNotas(d, ID, '2026-1C', SISTEMAS_GENERICOS[0]!, nuevoId)).criterio!.instancias, 2);
});
