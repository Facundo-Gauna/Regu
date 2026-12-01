// «Usar la estructura de la cátedra»: arma las partes de la regla en la cursada sin perder las notas cargadas.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as A from '../src/datos/acciones.ts';
import type { Cursada, DatosUsuario, ReglaCursada } from '../src/motor/tipos.ts';
import { PARTE_PUNTOS } from '../src/vista/seguimiento.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const reglas: ReglaCursada[] = JSON.parse(readFileSync(join(raiz, 'datos/reglas/utn-frvm-isi-2026.json'), 'utf8')).reglas;
const regla = (id: string) => reglas.find(r => r.materiaId === id)!;

const AGA = 'algebra-geometria-analitica';
const AED = 'algoritmos-estructuras-datos';
const C = '2026-1C';

const datos = (materiaId: string, extra: Partial<Cursada> = {}): DatosUsuario => ({
  perfil: { planId: 'utn-frvm-isi-2023', calendarioId: 'utn-frvm-2026-27', anioIngreso: 2026 },
  materias: [{ materiaId, finales: [], cursadas: [{ id: C, ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando', ...extra }] }],
  electivasElegidas: [],
  requisitos: [],
});
const cursada = (d: DatosUsuario, materiaId: string) => d.materias.find(m => m.materiaId === materiaId)!.cursadas.find(c => c.id === C)!;
const ids = () => { let i = 0; return () => `n${++i}`; };

test('partes: arma RA 1-3 con sus componentes, conserva la nota cargada y saca el criterio propio', () => {
  const antes = datos(AGA, {
    evaluaciones: [{ id: 'q1', nombre: 'Cuestionario 1', tipo: 'otra', nota: 9 }, { id: 'x', nombre: 'Otra cosa', tipo: 'parcial', nota: 5 }],
    criterio: { promocion: { promedioMin: 8 }, regular: { promedioMin: 6 } },
    umbrales: { promocion: 8, regular: 6 },
  });
  const copia = structuredClone(antes);
  const d = A.usarEstructuraDeRegla(antes, AGA, C, regla(AGA), ids());
  assert.deepEqual(antes, copia); // no muta el original
  const c = cursada(d, AGA);
  assert.deepEqual(c.estructura, {
    partes: [{ id: 'ra1', nombre: 'RA 1', peso: 1 }, { id: 'ra2', nombre: 'RA 2', peso: 1 }, { id: 'ra3', nombre: 'RA 3', peso: 1 }],
    minimoParte: 6,
    referencias: { promocion: 7, regular: 6 },
  });
  assert.equal(c.criterio, undefined);
  assert.equal(c.umbrales, undefined);
  assert.deepEqual(c.evaluaciones!.map(e => [e.nombre, e.parte, e.peso, e.nota]), [
    ['Actividad integradora 1', 'ra1', 80, null],
    ['Cuestionario 1', 'ra1', 20, 9],
    ['Actividad integradora 2', 'ra2', 70, null],
    ['Cuestionario 2', 'ra2', 30, null],
    ['Actividad integradora 3', 'ra3', 100, null],
    ['Otra cosa', 'ra1', undefined, 5],
  ]);
  assert.equal(c.evaluaciones!.find(e => e.nombre === 'Cuestionario 1')!.id, 'q1');
});

test('puntos: una sola parte «Puntos» y las notas que había pasan a ella', () => {
  const d = A.usarEstructuraDeRegla(datos(AED, { evaluaciones: [{ id: 'p1', nombre: 'Parcial 1', tipo: 'parcial', nota: 8 }] }), AED, C, regla(AED), ids());
  const c = cursada(d, AED);
  assert.deepEqual(c.estructura, { partes: [{ id: PARTE_PUNTOS, nombre: 'Puntos', peso: 1 }], sinMinimo: true });
  assert.deepEqual(c.evaluaciones, [{ id: 'p1', nombre: 'Parcial 1', tipo: 'parcial', nota: 8, parte: PARTE_PUNTOS }]);
});

test('una regla de notas o de texto, o una cursada que no existe, no cambian nada', () => {
  const d = datos('fisica-1');
  assert.equal(A.usarEstructuraDeRegla(d, 'fisica-1', C, regla('fisica-1'), ids()), d);
  assert.equal(A.usarEstructuraDeRegla(d, 'fisica-1', C, regla('analisis-matematico-1'), ids()), d);
  assert.equal(A.usarEstructuraDeRegla(d, AGA, C, regla(AGA), ids()), d);
});
