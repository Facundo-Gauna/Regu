// Regla de cátedra en la pantalla de notas: cuándo se calcula su veredicto sobre la cursada y cuándo se ofrece
// «Usar la estructura de la cátedra». Reglas por partes (Álgebra) y por puntos (Algoritmos, Paradigmas).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Cursada, Evaluacion, ReglaCursada } from '../src/motor/tipos.ts';
import { PARTE_PUNTOS, reglaEnCursada } from '../src/vista/seguimiento.ts';
import { estructuraDeCatedra } from '../src/vista/estructura.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const reglas: ReglaCursada[] = JSON.parse(readFileSync(join(raiz, 'datos/reglas/utn-frvm-isi-2026.json'), 'utf8')).reglas;
const regla = (id: string) => reglas.find(r => r.materiaId === id)!;

const AGA = 'algebra-geometria-analitica';
const AED = 'algoritmos-estructuras-datos';
const PDP = 'paradigmas-programacion';

let n = 0;
const ev = (nombre: string, nota: number | null, extra: Partial<Evaluacion> = {}): Evaluacion => ({ id: `e${++n}`, nombre, tipo: 'otra', nota, ...extra });
type C = Pick<Cursada, 'evaluaciones' | 'umbrales' | 'estructura' | 'criterio'>;

/** Álgebra con la estructura de la cátedra y una nota por componente (RA 1: 80/20, RA 2: 70/30, RA 3: 100). */
const algebra = (ra1: [number, number], ra2: [number, number], ra3: number): C => ({
  estructura: estructuraDeCatedra(regla(AGA))!.estructura,
  evaluaciones: [
    ev('Actividad integradora 1', ra1[0], { parte: 'ra1', peso: 80 }), ev('Cuestionario 1', ra1[1], { parte: 'ra1', peso: 20 }),
    ev('Actividad integradora 2', ra2[0], { parte: 'ra2', peso: 70 }), ev('Cuestionario 2', ra2[1], { parte: 'ra2', peso: 30 }),
    ev('Actividad integradora 3', ra3, { parte: 'ra3', peso: 100 }),
  ],
});

test('partes: sin estructura se ofrece la de la cátedra y no se calcula nada', () => {
  const r = reglaEnCursada({ evaluaciones: [ev('Parcial', 8)] }, regla(AGA));
  assert.equal(r.modo, 'ofrecer');
  assert.equal(r.promocion, undefined);
  assert.equal(r.regular, undefined);
  assert.deepEqual(r.dependeDeVos, regla(AGA).tambien);
});

test('partes: con una estructura propia de otras partes también se ofrece la de la cátedra', () => {
  const r = reglaEnCursada({ estructura: { partes: [{ id: 'x1', nombre: 'Parcial', peso: 1 }] }, evaluaciones: [ev('Parcial', 8, { parte: 'x1' })] }, regla(AGA));
  assert.equal(r.modo, 'ofrecer');
  assert.equal(r.promocion, undefined);
});

test('partes: con las partes de la cátedra (ra1, ra2, ra3) se calcula el veredicto de la regla', () => {
  const r = reglaEnCursada(algebra([8, 8], [8, 8], 8), regla(AGA));
  assert.equal(r.modo, 'calcula');
  assert.equal(r.promocion!.estado, 'cumple');
  assert.equal(r.regular!.estado, 'cumple');
  assert.match(r.promocion!.detalles.join(' '), /según la planificación 2026/);
});

test('partes: dos RA aprobados y promedio 6 regulariza pero no promociona (2 de 3, no todas)', () => {
  // RA 1 = 8, RA 2 = 8, RA 3 = 3: promedio 6,33
  const r = reglaEnCursada(algebra([8, 8], [8, 8], 3), regla(AGA));
  assert.equal(r.modo, 'calcula');
  assert.equal(r.promocion!.estado, 'no-cumple');
  assert.equal(r.regular!.estado, 'cumple');
});

test('partes: las mismas partes con criterio propio igual calculan la regla (las partes mandan)', () => {
  const c = { ...algebra([8, 8], [8, 8], 8), criterio: { promocion: { promedioMin: 9 }, regular: { promedioMin: 4 } } };
  assert.equal(reglaEnCursada(c, regla(AGA)).modo, 'calcula');
});

test('puntos: sin estructura se ofrece la de la cátedra, con una línea de cómo se cuentan los puntos', () => {
  for (const id of [AED, PDP]) {
    const r = reglaEnCursada({ evaluaciones: [ev('Parcial 1', 8)] }, regla(id));
    assert.equal(r.modo, 'ofrecer', id);
    assert.equal(r.promocion, undefined);
    assert.equal(r.puntos, 'Un 8 en algo que vale 20 puntos suma 16 de 100: cargá los puntos como porcentaje de cada nota.');
  }
});

test('puntos: la estructura de la cátedra es una sola parte «Puntos», sin mínimo por parte', () => {
  const e = estructuraDeCatedra(regla(AED))!;
  assert.deepEqual(e.estructura, { partes: [{ id: PARTE_PUNTOS, nombre: 'Puntos', peso: 1 }], sinMinimo: true });
  assert.deepEqual(e.evaluaciones, []);
  assert.equal(estructuraDeCatedra(regla('analisis-matematico-1')), null);
  assert.equal(estructuraDeCatedra(regla('fisica-1')), null);
});

test('puntos: con la estructura de la cátedra, justo 80 de 100 alcanza; regularizar queda sin número', () => {
  const c: C = { estructura: estructuraDeCatedra(regla(AED))!.estructura, evaluaciones: [ev('Parcial 1', 10, { parte: PARTE_PUNTOS, peso: 50 }), ev('Parcial 2', 6, { parte: PARTE_PUNTOS, peso: 50 })] };
  const r = reglaEnCursada(c, regla(AED));
  assert.equal(r.modo, 'calcula');
  assert.equal(r.promocion!.estado, 'cumple');
  assert.match(r.promocion!.detalles.join(' '), /80 de 100 puntos/);
  assert.equal(r.regular!.estado, 'pendiente');
  assert.deepEqual(r.regular!.detalles, ['La planificación 2026 no fija un mínimo para regularizar.']);
  assert.ok(r.puntos);
});

test('puntos: 79 de 100 no alcanza', () => {
  const c: C = { estructura: estructuraDeCatedra(regla(PDP))!.estructura, evaluaciones: [ev('Parcial 1', 10, { parte: PARTE_PUNTOS, peso: 50 }), ev('Parcial 2', 5.8, { parte: PARTE_PUNTOS, peso: 50 })] };
  assert.equal(reglaEnCursada(c, regla(PDP)).promocion!.estado, 'no-cumple');
});

test('nada promete un resultado', () => {
  const textos = [
    reglaEnCursada(algebra([8, 8], [8, 8], 8), regla(AGA)),
    reglaEnCursada({ estructura: estructuraDeCatedra(regla(AED))!.estructura, evaluaciones: [ev('P', 9, { parte: PARTE_PUNTOS, peso: 90 })] }, regla(AED)),
  ].flatMap(r => [...(r.promocion?.detalles ?? []), ...(r.regular?.detalles ?? []), r.puntos ?? '']);
  for (const t of textos) assert.doesNotMatch(t, /vas a|seguro|garantiz/i, t);
});

// ---------- Lo que ya andaba: reglas de notas y de texto ----------

test('notas: sin estructura ni criterio se calcula; con estructura o criterio propio manda lo del alumno', () => {
  const r = regla('fisica-1');
  assert.equal(reglaEnCursada({ evaluaciones: [ev('Parcial 1', 8)] }, r).modo, 'calcula');
  assert.ok(reglaEnCursada({ evaluaciones: [ev('Parcial 1', 8)] }, r).promocion);
  assert.equal(reglaEnCursada({ evaluaciones: [], criterio: { promocion: { promedioMin: 8 }, regular: { promedioMin: 6 } } }, r).modo, 'propia');
  assert.equal(reglaEnCursada({ evaluaciones: [], estructura: { partes: [{ id: 'a', nombre: 'A', peso: 1 }] } }, r).modo, 'propia');
  assert.equal(reglaEnCursada({}, r).puntos, undefined);
});

test('texto: no se calcula ni se ofrece estructura', () => {
  const r = reglaEnCursada({ evaluaciones: [ev('Parcial 1', 8)] }, regla('analisis-matematico-1'));
  assert.equal(r.modo, 'texto');
  assert.equal(r.promocion, undefined);
});
