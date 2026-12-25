// La lógica de las pantallas de notas completas: textos y marcas, guardar una evaluación, «Cuentan» y el total de notas.

import 'fake-indexeddb/auto';
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import type { CriterioAprobacion, Cursada, DatosUsuario, Evaluacion } from '../src/motor/tipos.ts';
import * as A from '../src/datos/acciones.ts';
import * as O from '../src/vista/opciones.ts';
import * as E from '../src/vista/editor-notas.ts';
import { calcular } from '../src/vista/estructura.ts';
import { resumenCorto } from '../src/vista/seguimiento.ts';
import { estadoEnCurso } from '../src/vista/inicio.ts';
import * as store from '../src/app/store.ts';
import { calendario, plan, usuario } from './ayuda.ts';

const F = await import('../src/vista/evaluacion.ts');

const ev = (id: string, nota: number | null, extra: Partial<Evaluacion> = {}): Evaluacion => ({ id, nombre: id, tipo: 'parcial', nota, ...extra });
const conceptual = (id: string, resultado?: 'aprobado' | 'desaprobado', extra: Partial<Evaluacion> = {}) => ev(id, null, { conceptual: true, ...(resultado ? { resultado } : {}), ...extra });
const cursada = (extra: Partial<Cursada> = {}): Cursada => ({ id: '2026-1C', ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando', ...extra });
const datos = (c: Cursada) => usuario([{ materiaId: 'fisica-1', cursadas: [c], finales: [] }]);
const guardada = (d: DatosUsuario) => d.materias[0]!.cursadas[0]!;
const ids = () => {
  let n = 0;
  return () => `n${++n}`;
};
const cada = (instancias: number): CriterioAprobacion => ({ promocion: { cadaInstanciaMin: 8 }, regular: { cadaInstanciaMin: 6 }, instancias });

// ---------- Textos ----------

test('textoValor y textoEstado: aprobado, desaprobado, el número o nada', () => {
  assert.equal(O.textoValor(conceptual('a', 'aprobado')), 'Aprobado');
  assert.equal(O.textoValor(conceptual('a', 'desaprobado')), 'Desaprobado');
  assert.equal(O.textoValor(conceptual('a')), '–');
  assert.equal(O.textoValor(ev('a', 7.5)), '7,5');
  assert.equal(O.textoValor(ev('a', null)), '–');
  assert.equal(O.textoEstado(conceptual('a')), 'sin cargar');
  assert.equal(O.textoEstado(ev('a', null)), 'sin nota');
  assert.equal(O.textoEstado(conceptual('a', 'aprobado')), 'Aprobado');
});

test('marcas: solo lo que la evaluación usa', () => {
  assert.deepEqual(O.marcas(ev('a', 7)), []);
  assert.deepEqual(O.marcas(conceptual('a')), ['aprobado o desaprobado']);
  assert.deepEqual(O.marcas(conceptual('a', undefined, { frena: 'promocion' })), ['aprobado o desaprobado para promocionar']);
  assert.deepEqual(O.marcas(conceptual('a', undefined, { frena: 'promocion', opcional: true })), ['aprobado o desaprobado', 'opcional']);
  assert.deepEqual(O.marcas(conceptual('a', 'aprobado')), []);
  assert.deepEqual(O.marcas(conceptual('a', 'aprobado', { frena: 'promocion' })), ['solo para promocionar']);
  assert.deepEqual(O.marcas(ev('a', 7, { minimo: 6 })), ['mínimo 6']);
  assert.deepEqual(O.marcas(ev('a', 7, { minimo: 6.5, frena: 'promocion' })), ['mínimo 6,5 para promocionar']);
  assert.deepEqual(O.marcas(ev('a', 7), '7,5'), ['mínimo 7,5']);
  assert.deepEqual(O.marcas(ev('a', 7, { opcional: true })), ['opcional']);
});

test('tono: el del resultado o el del mínimo propio; si no, el de siempre', () => {
  assert.equal(O.tonoValor(conceptual('a', 'aprobado')), 'aprobada');
  assert.equal(O.tonoValor(conceptual('a', 'desaprobado')), 'recursar');
  assert.equal(O.tonoValor(conceptual('a')), 'bloqueada');
  assert.equal(O.tonoValor(conceptual('a', 'desaprobado', { opcional: true })), 'bloqueada');
  assert.equal(O.tonoValor(ev('a', 5, { minimo: 6 })), 'recursar');
  assert.equal(O.tonoValor(ev('a', 6, { minimo: 6 })), 'aprobada');
  assert.equal(O.tonoValor(ev('a', 6)), null);
  assert.equal(O.tonoValor(ev('a', null, { minimo: 6 })), null);
});

test('«no cuenta» se dice solo de algo cargado, y nunca de una conceptual', () => {
  const mejores = { cuenta: false, motivo: 'mejores' as const, mejores: 2 };
  assert.equal(O.textoNoCuenta(mejores, ev('a', 4)), 'No cuenta: están las mejores 2');
  assert.equal(O.textoNoCuenta(mejores, ev('a', null)), null);
  assert.equal(O.textoNoCuenta({ cuenta: false, motivo: 'conceptual' }, conceptual('a', 'aprobado')), null);
  assert.equal(O.textoNoCuenta({ cuenta: true }, ev('a', 4)), null);
  assert.equal(O.textoNoCuenta(undefined, ev('a', 4)), null);
});

test('sin total: con un resultado cargado no se dice que no hay notas', () => {
  assert.equal(O.textoSinTotal([ev('a', null)]), 'Todavía no hay notas cargadas');
  assert.equal(O.textoSinTotal([conceptual('a', 'aprobado')]), 'Sin promedio: todavía no hay notas con número');
});

test('lista de materias e Inicio: «sin cargar» con una conceptual pendiente; con un resultado no es «Sin notas»', () => {
  assert.equal(resumenCorto({ evaluaciones: [conceptual('tp'), ev('p', null)] }), '2 sin cargar');
  assert.equal(resumenCorto({ evaluaciones: [ev('a', null), ev('p', null)] }), '2 sin nota');
  assert.equal(estadoEnCurso({ cursada: cursada({ evaluaciones: [conceptual('tp', 'aprobado')] }), porCerrar: null }).etiqueta, 'Sin promedio');
  assert.equal(estadoEnCurso({ cursada: cursada({ evaluaciones: [ev('a', null)] }), porCerrar: null }).etiqueta, 'Sin notas');
});

test('«todavía puede sumar» nombra solo las opcionales que pueden mover el resultado', () => {
  const c = {
    estructura: { partes: [{ id: 'p', nombre: 'P', peso: 1 }], sinMinimo: true },
    evaluaciones: [ev('a', 7, { parte: 'p' }), ev('buena', null, { parte: 'p', opcional: true }), ev('suelta', null, { opcional: true })],
  };
  const r = calcular(c, { promocion: 8, regular: 6 }).promocion;
  assert.equal(r.estado, 'pendiente');
  assert.deepEqual(r.detalles, ['Con lo cargado no alcanza, pero todavía puede sumar «buena» (opcional).']);
});

// ---------- Guardar una evaluación ----------

test('guardar una conceptual escribe y borra el resultado', () => {
  const d = datos(cursada({ evaluaciones: [conceptual('tp', 'aprobado', { frena: 'promocion' })] }));
  const sin = F.cambioEvaluacion('fisica-1', '2026-1C', conceptual('tp', undefined, { frena: 'promocion' }))(d);
  assert.deepEqual(guardada(sin).evaluaciones, [conceptual('tp', undefined, { frena: 'promocion' })]);
  const con = F.cambioEvaluacion('fisica-1', '2026-1C', conceptual('tp', 'desaprobado'))(sin);
  assert.equal(guardada(con).evaluaciones![0]!.resultado, 'desaprobado');
  const nueva = F.cambioEvaluacion('fisica-1', '2026-1C', conceptual('otro', 'aprobado'))(con);
  assert.equal(guardada(nueva).evaluaciones![1]!.resultado, 'aprobado');
});

test('un guardado rechazado devuelve los mismos datos', () => {
  const d = datos(cursada({ evaluaciones: [ev('a', 7)] }));
  assert.equal(F.cambioEvaluacion('fisica-1', '2026-1C', ev('a', 7, { minimo: 20 }))(d), d);
});

test('el formulario conserva cómo se califica, el mínimo y «opcional», sin cambiar lo que no cambió', () => {
  for (const inicial of [conceptual('a', 'aprobado', { frena: 'promocion', opcional: true }), ev('a', 7, { minimo: 6, frena: 'promocion' }), ev('a', 7, { opcional: true }), ev('a', 7)]) {
    const { id, nombre, tipo, nota } = inicial;
    const opciones = F.opcionesFormulario(inicial, !!inicial.conceptual, inicial.resultado ?? '');
    assert.ok(E.mismosDatos(inicial, { id, nombre, tipo, nota, ...opciones }), JSON.stringify(opciones));
  }
  assert.deepEqual(F.opcionesFormulario(conceptual('a', 'aprobado'), true, ''), { conceptual: true });
  assert.deepEqual(F.opcionesFormulario(undefined, true, 'desaprobado'), { conceptual: true, resultado: 'desaprobado' });
  assert.deepEqual(F.opcionesFormulario(undefined, false, 'aprobado'), {});
});

test('un recuperatorio se califica como la que reemplaza, y al editar solo se ofrecen las de la misma forma', () => {
  const lista = [ev('p1', 4), conceptual('tp', 'desaprobado'), ev('r', null, { tipo: 'recuperatorio' })];
  assert.equal(F.esConceptual('recuperatorio', 'tp', lista, undefined), true);
  assert.equal(F.esConceptual('recuperatorio', 'p1', lista, undefined), false);
  assert.equal(F.esConceptual('parcial', 'tp', lista, undefined), false);
  assert.equal(F.esConceptual('parcial', '', lista, lista[1]), true);
  assert.deepEqual(F.reemplazables(lista, undefined).map(e => e.id), ['p1', 'tp']);
  assert.deepEqual(F.reemplazables(lista, lista[2]).map(e => e.id), ['p1']);
  assert.deepEqual(F.reemplazables(lista, lista[1]).map(e => e.id), []);
});

// ---------- El store ----------

before(async () => {
  (globalThis as Record<string, unknown>)['document'] = { addEventListener() {}, hidden: false };
  await store.iniciar({ ejemplo: false });
  store.crearPerfil(plan.id, calendario.id, 2026);
});

test('actualizar y actualizarConDeshacer dicen si los datos cambiaron', async () => {
  const agregar = (d: DatosUsuario) => A.agregarCursada(d, 'fisica-1', { ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando' });
  assert.equal(store.actualizar(agregar), true);
  const antes = store.obtenerEstado().datos;
  assert.equal(store.actualizar(d => d), false);
  assert.equal(store.actualizarConDeshacer('Nada', d => d), false);
  assert.equal(store.obtenerEstado().datos, antes);
  assert.equal(store.obtenerEstado().deshacer, undefined);
  assert.equal(store.actualizarConDeshacer('Borraste', d => A.borrarMateria(d, 'fisica-1')), true);
  assert.equal(store.obtenerEstado().deshacer?.texto, 'Borraste');
  await store.esperarGuardado();
});

// ---------- El editor ----------

const borrador = (evaluaciones: Evaluacion[], extra: Partial<Cursada> = {}) => E.borradorDe(cursada({ evaluaciones, ...extra }));

test('«Cuentan»: con dos o más obligatorias con número y sin porcentajes', () => {
  const b = borrador([ev('a', 7), ev('b', null), ev('c', null), conceptual('tp'), ev('o', null, { opcional: true })]);
  assert.deepEqual(E.cuentanDe(b, E.PARTE_LISTA, false), {
    valor: '',
    opciones: [{ valor: '', etiqueta: 'Todas' }, { valor: '1', etiqueta: 'Las mejores 1 de 3' }, { valor: '2', etiqueta: 'Las mejores 2 de 3' }],
  });
  assert.equal(E.cuentanDe(borrador([ev('a', 7), conceptual('tp')]), E.PARTE_LISTA, false), null);
  assert.equal(E.cuentanDe(E.repartir(b, E.PARTE_LISTA), E.PARTE_LISTA, false), null);
  assert.equal(E.cuentanDe(b, E.PARTE_LISTA, true), null);
  const puntos = borrador([ev('a', 7, { parte: O.PARTE_PUNTOS }), ev('b', 7, { parte: O.PARTE_PUNTOS })], { estructura: { partes: [{ id: O.PARTE_PUNTOS, nombre: 'Puntos', peso: 1 }] } });
  assert.equal(E.cuentanDe(puntos, O.PARTE_PUNTOS, false), null);
});

test('«Cuentan» ya puesto se ve siempre, para poder sacarlo', () => {
  const b = E.ponerMejores(borrador([ev('a', 7), ev('b', null)]), E.PARTE_LISTA, '2');
  assert.equal(E.cuentanDe(b, E.PARTE_LISTA, true)?.valor, '2');
  assert.deepEqual(E.cuentanDe(b, E.PARTE_LISTA, true)?.opciones.map(o => o.etiqueta), ['Todas', 'Las mejores 1 de 2', 'Las mejores 2 de 2']);
  assert.deepEqual(E.ponerMejores(b, E.PARTE_LISTA, ''), borrador([ev('a', 7), ev('b', null)]));
});

test('total de notas desfasado: se avisa el número correcto, sin cambiarlo solo', () => {
  const lista = [ev('a', null), ev('b', null), conceptual('tp')];
  const c = cursada({ evaluaciones: lista, criterio: cada(3) });
  assert.deepEqual(E.instanciasDesfasadas(E.borradorDe(c), c, undefined), { dicho: 3, correcto: 2 });
  for (const n of [2, 4]) {
    const otra = cursada({ evaluaciones: lista, criterio: cada(n) });
    assert.equal(E.instanciasDesfasadas(E.borradorDe(otra), otra, undefined), null);
  }
  const sinOpciones = cursada({ evaluaciones: [ev('a', null), ev('b', null)], criterio: cada(3) });
  assert.equal(E.instanciasDesfasadas(E.borradorDe(sinOpciones), sinOpciones, undefined), null);
});

test('sacar una con resultado dice «resultado»', () => {
  const b = borrador([conceptual('tp', 'aprobado')]);
  assert.match(E.sacar(b, 'tp').aviso!, /«tp» tiene resultado/);
  const armado = E.armar(b, cursada({ evaluaciones: [conceptual('tp', 'aprobado')] }), undefined, ids());
  assert.ok(armado.ok);
});

test('un recuperatorio toma el mínimo propio de la que reemplaza: el mismo color en todas las pantallas', () => {
  const p1: Evaluacion = { id: 'p1', nombre: 'P1', tipo: 'parcial', nota: 4, minimo: 8 };
  const recu: Evaluacion = { id: 'r', nombre: 'R', tipo: 'recuperatorio', nota: 7, reemplazaA: 'p1' };
  assert.equal(O.originalDe(recu, [p1, recu]), p1);
  assert.equal(O.originalDe(p1, [p1, recu]), p1);
  assert.equal(O.tonoValor(O.originalDe(recu, [p1, recu]), recu), 'recursar');
});
