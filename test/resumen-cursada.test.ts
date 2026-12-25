// «Qué nota necesito» en cada evaluación que falta, y cuándo pedir el porcentaje de una nota.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/vista/resumen-cursada.ts';
import * as S from '../src/vista/estructura.ts';
import type { CriterioAprobacion, Evaluacion, ReglaCursada } from '../src/motor/tipos.ts';

const ev = (id: string, nota: number | null, extra: Partial<Evaluacion> = {}): Evaluacion => ({ id, nombre: id, tipo: 'parcial', nota, ...extra });
const criterio: CriterioAprobacion = { promocion: { promedioMin: 8 }, regular: { promedioMin: 5 } };
const de = (c: Parameters<typeof R.notasNecesarias>[0], id: string, regla?: ReglaCursada) => R.notasNecesarias(c, regla).get(id);

test('con el promedio: la misma nota en todo lo que falta, redondeada hacia arriba', () => {
  const c = { criterio, evaluaciones: [ev('a', 7), ev('b', null), ev('c', null)] };
  assert.deepEqual(de(c, 'b'), { promocion: 8.5, regular: 4 });
  assert.deepEqual(de(c, 'c'), de(c, 'b'));
  assert.equal(de(c, 'a'), undefined);
  const tercios = { criterio: { ...criterio, promocion: { promedioMin: 8 } }, evaluaciones: [ev('a', 7), ev('b', 7), ev('c', null)], };
  assert.equal(de({ ...tercios, criterio: { promocion: { promedioMin: 7.111 }, regular: { promedioMin: 5 } } }, 'c')!.promocion, 7.34);
});

test('manda el mayor entre el mínimo de cada nota y el promedio', () => {
  const c = { criterio: { promocion: { cadaInstanciaMin: 8, promedioMin: 7 }, regular: { cadaInstanciaMin: 6 } }, evaluaciones: [ev('a', 9), ev('b', null)] };
  assert.deepEqual(de(c, 'b'), { promocion: 8, regular: 6 });
});

test('ya alcanza y ya no alcanza', () => {
  assert.deepEqual(de({ criterio, evaluaciones: [ev('a', 10), ev('b', 10), ev('c', null)] }, 'c'), { promocion: 4, regular: 'alcanza' });
  assert.deepEqual(de({ criterio, evaluaciones: [ev('a', 3), ev('b', null)] }, 'b'), { promocion: 'no-alcanza', regular: 7 });
  const cada = { promocion: { cadaInstanciaMin: 8 }, regular: { cadaInstanciaMin: 6 } };
  assert.deepEqual(de({ criterio: cada, evaluaciones: [ev('a', 7), ev('b', null)] }, 'b'), { promocion: 'no-alcanza', regular: 6 });
});

test('si se toman más notas que las cargadas, se reparte entre todas las que faltan', () => {
  const c = { criterio: { ...criterio, instancias: 3 }, evaluaciones: [ev('a', 6), ev('b', null)] };
  assert.deepEqual(de(c, 'b'), { promocion: 9, regular: 4.5 });
});

test('con todas las notas que se toman ya cargadas, una de más no dice qué falta: el veredicto ya está', () => {
  const tres = { criterio: { ...criterio, instancias: 3 }, evaluaciones: [ev('a', 8), ev('b', 6), ev('c', 9), ev('d', null)] };
  assert.equal(R.notasNecesarias(tres).size, 0);
  assert.equal(R.resumenCursada(tres).veredicto?.promocion?.estado, 'no-cumple');
  // sin saber cuántas se toman, sí se dice
  assert.equal(de({ criterio, evaluaciones: tres.evaluaciones }, 'd')?.promocion, 9);
});

test('un recuperatorio cuenta en el lugar de la que reemplaza', () => {
  const c = { criterio, evaluaciones: [ev('a', 2), ev('r', 8, { tipo: 'recuperatorio' as const, reemplazaA: 'a' }), ev('b', null)] };
  assert.deepEqual(de(c, 'b'), { promocion: 8, regular: 2 });
});

test('con partes: cuenta los porcentajes y el mínimo de la parte', () => {
  const c = {
    criterio: { promocion: { promedioMin: 7 }, regular: { promedioMin: 4 } },
    estructura: { partes: [{ id: 'p', nombre: 'P', peso: 1 }, { id: 'q', nombre: 'Q', peso: 1 }], minimoParte: 6 },
    evaluaciones: [ev('a', 9, { parte: 'p' }), ev('b', 4, { parte: 'q', peso: 50 }), ev('c', null, { parte: 'q', peso: 50 })],
  };
  assert.deepEqual(de(c, 'c'), { promocion: 8, regular: 8 });
});

test('no se muestra sin criterio, con estricto, con porcentajes a medias ni con una regla por puntos o partes', () => {
  assert.equal(R.notasNecesarias({ evaluaciones: [ev('a', null)] }).size, 0);
  const estricto = { criterio: { promocion: { promedioMin: 7, estricto: true }, regular: { promedioMin: 4 } }, evaluaciones: [ev('a', null)] };
  assert.deepEqual(de(estricto, 'a'), { regular: 4 });
  const medias = { criterio, estructura: { partes: [{ id: 'p', nombre: 'P', peso: 1 }] }, evaluaciones: [ev('a', 5, { parte: 'p', peso: 50 }), ev('b', null, { parte: 'p' })] };
  assert.equal(R.notasNecesarias(medias).size, 0);
  const puntos: ReglaCursada = { materiaId: 'm', ciclo: 2026, tipo: 'puntos', instancias: null, puntosTotal: 100, regular: { puntosMin: 60 }, recuperatorios: '', tambien: [], resumen: '', fuente: { archivo: '', seccion: '', cita: '' }, verificar: [] };
  const conRegla = { estructura: { partes: [{ id: 'puntos', nombre: 'Puntos', peso: 1 }], sinMinimo: true }, evaluaciones: [ev('a', null, { parte: 'puntos', peso: 20 })] };
  assert.equal(R.notasNecesarias(conRegla, puntos).size, 0);
});

test('el texto no promete nada', () => {
  assert.equal(R.textoNecesarias({ promocion: 8, regular: 5 }), 'Para promocionar, 8 o más · para regularizar, 5 o más');
  assert.equal(R.textoNecesarias({ promocion: 'no-alcanza', regular: 'alcanza' }), 'Para promocionar, ya no alcanza · para regularizar, con lo cargado ya alcanza');
  assert.equal(R.textoNecesarias({ regular: 4.5 }), 'Para regularizar, 4,5 o más');
  assert.equal(R.textoNecesarias(undefined), null);
});

test('una parte pide porcentaje si las otras lo usan o es la de puntos, y dice cuánto suman las demás', () => {
  const evaluaciones = [ev('a', 8, { parte: 'p', peso: 60 }), ev('b', null, { parte: 'q' }), ev('r', null, { tipo: 'recuperatorio', reemplazaA: 'a', parte: 'p', peso: 10 })];
  assert.deepEqual(S.porcentajeDeParte(evaluaciones, 'p'), { pide: true, otras: 60 });
  assert.deepEqual(S.porcentajeDeParte(evaluaciones, 'p', 'a'), { pide: true, otras: 0 });
  assert.deepEqual(S.porcentajeDeParte(evaluaciones, 'q'), { pide: false, otras: 0 });
  assert.deepEqual(S.porcentajeDeParte([], 'puntos'), { pide: true, otras: 0 });
  assert.deepEqual(S.porcentajeDeParte(evaluaciones, ''), { pide: false, otras: 0 });
  assert.deepEqual(['40', '12,5', '', '0', '101', 'x'].map(S.leerPorcentaje), [40, 12.5, null, null, null, null]);
});
