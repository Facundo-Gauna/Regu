// El borrador del editor de notas: mover, duplicar, cambiar de parte, sacar, repartir, guardar y puntos de partida.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as A from '../src/datos/acciones.ts';
import * as E from '../src/vista/editor-notas.ts';
import type { Cursada, DatosUsuario, Evaluacion, ReglaCursada } from '../src/motor/tipos.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const reglas: ReglaCursada[] = JSON.parse(readFileSync(join(raiz, 'datos/reglas/utn-frvm-isi-2026.json'), 'utf8')).reglas;
const regla = (id: string) => reglas.find(r => r.materiaId === id)!;

let n = 0;
const nuevoId = () => `n${++n}`;
const ev = (id: string, nota: number | null, extra: Partial<Evaluacion> = {}): Evaluacion => ({ id, nombre: id, tipo: 'parcial', nota, ...extra });
const cursada = (extra: Partial<Cursada> = {}): Cursada => ({ id: '2026-1C', ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando', ...extra });
const lista = () => cursada({ evaluaciones: [ev('Parcial 1', 8, { fecha: '2026-05-01' }), ev('Parcial 2', null), ev('TP', null, { tipo: 'tp' })] });
const partes = (extra: Partial<Cursada> = {}) => cursada({
  estructura: { partes: [{ id: 'a', nombre: 'Teoría', peso: 1 }, { id: 'b', nombre: 'Práctica', peso: 1 }], sinMinimo: true, minimoParte: 7, referencias: { promocion: 7, regular: 6 } },
  evaluaciones: [ev('t1', 8, { parte: 'a', peso: 60 }), ev('t2', null, { parte: 'a', peso: 40 }), ev('p1', null, { parte: 'b' })],
  ...extra,
});
const guardar = (b: E.BorradorNotas, c: Cursada, r?: ReglaCursada) => {
  const res = E.armar(b, c, r, nuevoId);
  assert.ok(res.ok, res.ok ? '' : res.error);
  return res;
};
const error = (b: E.BorradorNotas, c: Cursada) => {
  const res = E.armar(b, c, undefined, nuevoId);
  assert.ok(!res.ok, 'debería fallar');
  return res.error;
};
const nombres = (b: E.BorradorNotas, parte: string) => E.itemsDe(b, parte).map(x => x.nombre);
const LISTA = E.PARTE_LISTA;

test('el borrador de una cursada sin estructura es una sola lista y, sin tocar nada, sigue sin estructura', () => {
  const c = lista();
  const b = E.borradorDe(c);
  assert.deepEqual(b.partes.map(p => p.id), [LISTA]);
  assert.deepEqual(nombres(b, LISTA), ['Parcial 1', 'Parcial 2', 'TP']);
  const { guardado } = guardar(b, c);
  assert.equal(guardado.estructura, null);
  assert.deepEqual(guardado.evaluaciones, c.evaluaciones);
  assert.equal(guardado.criterio, undefined, 'sin tocar «cómo se aprueba» no se guarda ningún criterio');
});

test('con estructura, guardar sin tocar conserva ids, sinMinimo, mínimo, referencias y evaluaciones', () => {
  const c = partes();
  const { guardado } = guardar(E.borradorDe(c), c);
  assert.deepEqual(guardado.estructura, c.estructura);
  assert.deepEqual(guardado.evaluaciones, c.evaluaciones);
  assert.equal(guardado.criterio, undefined);
});

test('mover sube y baja dentro de su parte, sin pasarse de los bordes', () => {
  let b = E.mover(E.borradorDe(lista()), 'TP', -1);
  assert.deepEqual(nombres(b, LISTA), ['Parcial 1', 'TP', 'Parcial 2']);
  assert.deepEqual(nombres(E.mover(b, 'Parcial 1', -1), LISTA), ['Parcial 1', 'TP', 'Parcial 2']);
  b = E.mover(E.borradorDe(partes()), 't2', 1);
  assert.deepEqual([nombres(b, 'a'), nombres(b, 'b')], [['t1', 't2'], ['p1']]);
});

test('duplicar: id nuevo, sin nota, sin fecha; usa el número libre o agrega « 2»', () => {
  let b = E.duplicar(E.borradorDe(lista()), 'Parcial 1', nuevoId);
  assert.deepEqual(nombres(b, LISTA), ['Parcial 1', 'Parcial 3', 'Parcial 2', 'TP']);
  const copia = E.itemsDe(b, LISTA)[1]!.e;
  assert.notEqual(copia.id, 'Parcial 1');
  assert.deepEqual([copia.nota, copia.fecha, copia.reemplazaA, copia.tipo], [null, undefined, undefined, 'parcial']);
  b = E.duplicar(b, 'TP', nuevoId);
  assert.equal(nombres(b, LISTA)[4], 'TP 2');
  const con = E.duplicar(E.borradorDe(partes()), 't1', nuevoId);
  assert.deepEqual(E.itemsDe(con, 'a').map(x => [x.parte, x.peso])[1], ['a', '60']);
});

test('cambiar de parte conserva la nota, vacía el porcentaje y lleva su recuperatorio', () => {
  const c = partes({ evaluaciones: [ev('t1', 4, { parte: 'a', peso: 100 }), ev('r', 9, { tipo: 'recuperatorio', reemplazaA: 't1', parte: 'a' })] });
  const b = E.cambiarDeParte(E.borradorDe(c), 't1', 'b');
  assert.deepEqual(nombres(b, 'a'), []);
  const { guardado } = guardar(b, c);
  assert.deepEqual(guardado.evaluaciones.map(e => [e.id, e.parte, e.peso, e.nota]), [['t1', 'b', undefined, 4], ['r', 'b', undefined, 9]]);
});

test('sacar: lo vacío se va, lo que tiene nota queda «sin parte» y se avisa', () => {
  const c = partes();
  const vacia = E.sacar(E.borradorDe(c), 't2');
  assert.equal(vacia.aviso, undefined);
  assert.deepEqual(nombres(vacia.borrador, 'a'), ['t1']);
  const con = E.sacar(E.borradorDe(c), 't1');
  assert.match(con.aviso!, /«t1» tiene nota.*sin parte/);
  assert.deepEqual(E.sueltas(con.borrador).map(x => x.nombre), ['t1']);
  const g = guardar(E.sacar(con.borrador, 't2').borrador, c).guardado;
  assert.deepEqual(g.evaluaciones.map(e => [e.id, e.parte, e.peso, e.nota]), [['t1', undefined, undefined, 8], ['p1', 'b', undefined, null]]);
});

test('sacar en una lista plana nunca borra una nota cargada', () => {
  const r = E.sacar(E.borradorDe(lista()), 'Parcial 1');
  assert.match(r.aviso!, /tiene nota/);
  assert.deepEqual(nombres(r.borrador, LISTA), ['Parcial 1', 'Parcial 2', 'TP']);
});

test('quitar una parte: las notas quedan sin parte y lo vacío se va', () => {
  const c = partes();
  const r = E.quitarParte(E.borradorDe(c), 'a');
  assert.equal(r.conNota, 1);
  assert.deepEqual(r.borrador.partes.map(p => p.id), ['b']);
  const g = guardar(r.borrador, c).guardado;
  assert.deepEqual(g.estructura!.partes.map(p => p.id), ['b'], 'si ya tenía estructura, la conserva aunque quede una parte');
  assert.deepEqual(g.evaluaciones.map(e => [e.id, e.parte, e.nota]), [['t1', undefined, 8], ['p1', 'b', null]]);
});

test('repartir en partes iguales suma 100 exacto: 33,33 / 33,33 / 33,34', () => {
  const b = E.repartir(E.borradorDe(lista()), LISTA);
  assert.deepEqual(E.itemsDe(b, LISTA).map(x => x.peso), ['33,33', '33,33', '33,34']);
  assert.equal(E.sumaDeParte(b, LISTA), 'Suman 100 %');
  const g = guardar(b, lista()).guardado;
  assert.equal(g.evaluaciones.reduce((s, e) => s + e.peso!, 0), 100);
  assert.equal(g.estructura!.partes.length, 1);
  assert.notEqual(g.estructura!.partes[0]!.id, LISTA);
  assert.equal(g.estructura!.sinMinimo, true, 'una lista con porcentajes no inventa un mínimo por parte');
});

test('la suma dice qué falta o cuánto se pasa', () => {
  const con = (a: string, b: string, c: string) => {
    let x = E.borradorDe(lista());
    for (const [id, peso] of [['Parcial 1', a], ['Parcial 2', b], ['TP', c]] as const) x = E.editarItem(x, id, { peso });
    return E.sumaDeParte(x, LISTA);
  };
  assert.equal(con('', '', ''), null);
  assert.equal(con('50', '30', ''), 'Falta el porcentaje de TP');
  assert.equal(con('50', '20', '10'), 'Faltan 20 %');
  assert.equal(con('60', '30', '20'), 'Te pasaste por 10 %');
});

test('validar: nombres, porcentajes completos y que sumen 100', () => {
  const c = lista();
  const b = E.borradorDe(c);
  assert.match(error(E.editarItem(b, 'TP', { nombre: ' ' }), c), /necesitan un nombre/);
  assert.match(error(E.editarItem(b, 'TP', { peso: '10' }), c), /en todas o en ninguna/);
  assert.match(error(E.editarItem(E.repartir(b, LISTA), 'TP', { peso: '10' }), c), /tienen que sumar 100/);
  assert.match(error(E.editarItem(E.repartir(b, LISTA), 'TP', { peso: '0' }), c), /de 1 a 100/);
  assert.match(error({ ...E.borradorDe(partes()), minimo: '40' }, partes()), /de 1 a 10/);
});

test('la parte «Puntos» acepta sumas menores a 100', () => {
  const c = cursada({ estructura: { partes: [{ id: 'puntos', nombre: 'Puntos', peso: 1 }], sinMinimo: true }, evaluaciones: [ev('x', 8, { parte: 'puntos', peso: 20 })] });
  const b = E.borradorDe(c);
  assert.equal(E.sumaDeParte(b, 'puntos'), 'Suman 20 %');
  assert.deepEqual(guardar(b, c).guardado.estructura, c.estructura);
  assert.match(error(E.editarItem(b, 'x', { peso: '120' }), c), /de 1 a 100/);
});

test('volver a la lista simple quita partes y porcentajes, no las notas', () => {
  const c = partes();
  const g = guardar(E.aListaSimple(E.borradorDe(c)), c).guardado;
  assert.equal(g.estructura, null);
  assert.deepEqual(g.evaluaciones.map(e => [e.id, e.nota]), [['t1', 8], ['t2', null], ['p1', null]]);
});

test('cómo se aprueba: tocado se guarda; a medias, pide elegir', () => {
  const c = lista();
  const b = E.borradorDe(c);
  const campos = E.camposCriterio(b, c, undefined);
  assert.equal(campos.promocion.modo, null);
  const media = E.conCriterio(b, { ...campos, promocion: { ...campos.promocion, modo: 'cada' } });
  assert.match(error(media, c), /Elegí qué se pide/);
  const entera = E.conCriterio(media, { ...E.camposCriterio(media, c, undefined), regular: { modo: 'cada', cada: '6', promedio: '6' }, instancias: '3' });
  assert.deepEqual(guardar(entera, c).guardado.criterio, { promocion: { cadaInstanciaMin: 8 }, regular: { cadaInstanciaMin: 6 }, instancias: 3 });
});

const datos = (materiaId: string, c: Cursada, extra: Partial<DatosUsuario> = {}): DatosUsuario => ({
  perfil: { planId: 'utn-frvm-isi-2023', calendarioId: 'utn-frvm-2026-27', anioIngreso: 2026 },
  materias: [{ materiaId, finales: [], cursadas: [c] }],
  electivasElegidas: [], requisitos: [], ...extra,
});
const AGA = 'algebra-geometria-analitica';
const opcion = (grupos: E.GrupoPartida[], grupo: string, nombre: string) => grupos.find(g => g.titulo === grupo)!.opciones.find(o => o.nombre.includes(nombre))!;

test('puntos de partida: cátedra, propios, otra materia (sin notas) y comunes', () => {
  const d = datos(AGA, lista(), { sistemasNotas: [{ id: 's', nombre: 'Mío', evaluaciones: [{ nombre: 'P', tipo: 'parcial' }], criterio: { promocion: { promedioMin: 7 }, regular: { promedioMin: 5 } } }] });
  d.materias.push({ materiaId: 'fisica-2', finales: [], cursadas: [partes()] });
  const g = E.puntosDePartida(d, AGA, regla(AGA), id => `[${id}]`);
  assert.deepEqual(g.map(x => x.titulo), ['De tu cátedra', 'Tus sistemas', 'De otra materia tuya', 'Comunes']);
  assert.equal(opcion(g, 'De tu cátedra', 'regla').sinConfirmar, regla(AGA).verificar.length > 0);
  assert.equal(opcion(g, 'De tu cátedra', 'planificación').sinConfirmar, true);
  assert.equal(opcion(g, 'De otra materia tuya', '[fisica-2]').detalle, 't1, t2, p1');
  assert.deepEqual(E.puntosDePartida(datos(AGA, lista()), AGA, undefined, id => id).map(x => x.titulo), ['De tu cátedra', 'Comunes']);
});

test('un punto de partida carga el borrador sin guardar, conserva las notas y los ids de la regla', () => {
  const c = cursada({ evaluaciones: [{ id: 'q1', nombre: 'Cuestionario 1', tipo: 'otra', nota: 9 }], criterio: { promocion: { promedioMin: 8 }, regular: { promedioMin: 6 } }, umbrales: { promocion: 8, regular: 6 } });
  const copia = structuredClone(c);
  const d = datos(AGA, c);
  const g = E.puntosDePartida(d, AGA, regla(AGA), id => id);
  const b = E.aplicarPartida(E.borradorDe(c), c, opcion(g, 'De tu cátedra', 'regla'), nuevoId);
  assert.deepEqual(c, copia);
  const res = guardar(b, c, regla(AGA)).guardado;
  assert.deepEqual(res.estructura!.partes.map(p => p.id), ['ra1', 'ra2', 'ra3']);
  assert.equal(res.criterio, null, 'con la regla decide la cátedra');
  assert.equal(res.evaluaciones.find(e => e.id === 'q1')!.nota, 9);
  const guardada = A.guardarNotas(d, AGA, c.id, res).materias[0]!.cursadas[0]!;
  assert.equal(guardada.criterio, undefined);
  assert.equal(guardada.umbrales, undefined);
});

test('un sistema común en una lista: arma las notas, conserva la cargada y fija cómo se aprueba', () => {
  const c = cursada({ evaluaciones: [ev('parcial 1', 9)] });
  const g = E.puntosDePartida(datos('x', c), 'x', undefined, id => id);
  const res = guardar(E.aplicarPartida(E.borradorDe(c), c, opcion(g, 'Comunes', 'promoción con 8'), nuevoId), c).guardado;
  assert.equal(res.estructura, null);
  assert.deepEqual(res.evaluaciones.map(e => [e.nombre, e.nota]), [['parcial 1', 9], ['Parcial 2', null]]);
  assert.deepEqual(res.criterio, { promocion: { cadaInstanciaMin: 8 }, regular: { cadaInstanciaMin: 6 }, instancias: 2 });
});

test('tres partes desde una lista: queda con estructura y las notas no se pierden', () => {
  const c = lista();
  const g = E.puntosDePartida(datos('x', c), 'x', undefined, id => id);
  const res = guardar(E.aplicarPartida(E.borradorDe(c), c, opcion(g, 'Comunes', 'Tres partes'), nuevoId), c).guardado;
  assert.equal(res.estructura!.partes.length, 3);
  assert.equal(res.evaluaciones.find(e => e.id === 'Parcial 1')!.nota, 8);
});

test('el borrador sin guardar se recupera; si la cursada cambió, se tira', () => {
  const c = lista();
  const b = E.editarItem(E.borradorDe(c), 'TP', { nombre: 'TP final' });
  E.recordarBorrador('m/c', c, b);
  assert.deepEqual(E.recuperarBorrador('m/c', structuredClone(c)), b);
  assert.equal(E.recuperarBorrador('m/c', { ...c, evaluaciones: [] }), null);
  assert.equal(E.recuperarBorrador('m/c', c), null, 'el borrador viejo no vuelve');
  E.recordarBorrador('m/c', c, E.borradorDe(c));
  assert.equal(E.recuperarBorrador('m/c', c), null, 'sin cambios no hay nada que recuperar');
});

test('lo que queda «sin parte» sigue sin contar aunque quede una sola parte', () => {
  const c = lista();
  const dos = E.agregarParte(E.borradorDe(c), nuevoId);
  const { borrador } = E.quitarParte(dos, LISTA);
  assert.equal(E.esLista(borrador), false, 'con notas sueltas no vuelve a ser una lista: contarían de nuevo');
  const { guardado } = guardar(borrador, c);
  assert.equal(guardado.estructura?.partes.length, 1);
  assert.equal(guardado.evaluaciones.find(e => e.id === 'Parcial 1')?.parte, undefined);
});

test('en una lista, sacar una evaluación vacía no deja «sin parte» a su recuperatorio con nota', () => {
  const c = cursada({ evaluaciones: [ev('P1', null), ev('R', 7, { tipo: 'recuperatorio', reemplazaA: 'P1' })] });
  const { borrador } = E.sacar(E.borradorDe(c), 'P1');
  assert.equal(E.sueltas(borrador).length, 0);
  const { guardado } = guardar(borrador, c);
  assert.equal(guardado.estructura, null);
  assert.deepEqual(guardado.evaluaciones.map(e => e.id), ['R']);
});

test('mismosDatos no mira el orden de las claves', () => {
  assert.ok(E.mismosDatos({ a: 1, b: [{ c: 2, d: 3 }] }, { b: [{ d: 3, c: 2 }], a: 1 }));
  assert.ok(!E.mismosDatos({ a: 1 }, { a: 1, b: 2 }));
  assert.ok(!E.mismosDatos([1, 2], [2, 1]));
  const c = partes();
  assert.ok(E.mismosDatos(guardar(E.borradorDe(c), c).previa, c), 'guardar sin tocar no cambia la cursada');
});
