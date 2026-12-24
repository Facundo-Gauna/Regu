import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularTuAnio, fraseMaterias, rachaActual, textoAlternativo, TODOS_VISIBLES } from '../src/vista/tu-anio.ts';
import type { IntentoFinal } from '../src/motor/tipos.ts';

type R = Parameters<typeof calcularTuAnio>[0];
type D = Parameters<typeof calcularTuAnio>[1];

const apr = (nota: number | null, fecha: string, forma: 'final' | 'directa' | 'equivalencia' = 'final', clase = 'materia') =>
  ({ clase, estado: { estado: 'aprobada' as const, nota, forma, fechaAprobacion: fecha } });
const pend = { clase: 'materia', estado: { estado: 'no-cursada' as const } };
const mat = (finales: IntentoFinal[] = [], aprobacion?: D['materias'][number]['aprobacion']) =>
  ({ materiaId: 'x', cursadas: [], finales, ...(aprobacion ? { aprobacion } : {}) }) as D['materias'][number];
const fin = (fecha: string, resultado: IntentoFinal['resultado'], nota?: number): IntentoFinal => ({ fecha, resultado, ...(nota !== undefined ? { nota } : {}) });

test('cuenta aprobadas del año y total, promedios y avance', () => {
  const r: R = { materias: [apr(8, '2026-03-10'), apr(6, '2026-07-01'), apr(9, '2025-12-01'), apr(null, '2026-02-01', 'directa'), pend, apr(10, '2026-05-01', 'final', 'electiva')] };
  const d: D = { materias: [mat([fin('2026-04-01', 'insuficiente', 2)])] };
  const t = calcularTuAnio(r, d, 2026);
  assert.equal(t.aprobadasAnio, 3);
  assert.equal(t.aprobadasTotal, 4);
  assert.equal(t.totalPlan, 5);
  assert.equal(t.avancePct, 80);
  assert.equal(t.promedioSinAplazos, 8.25);
  assert.equal(t.promedioConAplazos, 7);
  assert.equal(t.mejorNota, 8);
  assert.equal(fraseMaterias(t), '3 este año · 4 de 5');
  assert.equal(t.hayDatos, true);
});

test('equivalencias no cuentan para la mejor nota; sin notas del año no hay mejor nota', () => {
  const r: R = { materias: [apr(10, '2026-03-01', 'equivalencia'), apr(null, '2026-03-02', 'directa')] };
  const t = calcularTuAnio(r, { materias: [] }, 2026);
  assert.equal(t.mejorNota, null);
  assert.equal(t.aprobadasAnio, 2);
});

test('sin datos del año: vacío y sin dividir por cero', () => {
  const t = calcularTuAnio({ materias: [] }, { materias: [] }, 2026);
  assert.deepEqual([t.aprobadasAnio, t.aprobadasTotal, t.totalPlan, t.avancePct, t.mejorNota, t.racha, t.promedioSinAplazos, t.hayDatos], [0, 0, 0, 0, null, 0, null, false]);
  const solo = calcularTuAnio({ materias: [apr(7, '2025-03-01'), pend] }, { materias: [] }, 2026);
  assert.equal(solo.hayDatos, false);
  assert.equal(solo.aprobadasTotal, 1);
});

test('un aplazo en el año alcanza para que haya datos', () => {
  const t = calcularTuAnio({ materias: [pend] }, { materias: [mat([fin('2026-02-10', 'insuficiente', 3)])] }, 2026);
  assert.equal(t.hayDatos, true);
  assert.equal(t.finalesAnio, 1);
  assert.equal(t.aprobadasAnio, 0);
});

test('racha: aprobados seguidos desde el último final hacia atrás, hasta el primer aplazo', () => {
  const d: D = { materias: [
    mat([fin('2026-02-01', 'aprobado', 7), fin('2026-05-01', 'insuficiente', 2)]),
    mat([fin('2026-06-01', 'aprobado', 8)]),
    mat([fin('2026-07-01', 'aprobado', 9)]),
  ] };
  assert.equal(rachaActual(d), 2);
  assert.equal(rachaActual({ materias: [...d.materias, mat([fin('2026-08-01', 'insuficiente', 1)])] }), 0);
});

test('racha: los ausentes no cortan ni suman; la aprobación por final sin intento cargado cuenta; directas no', () => {
  const d: D = { materias: [
    mat([fin('2026-02-01', 'aprobado', 7), fin('2026-03-01', 'ausente')]),
    mat([], { forma: 'final', nota: 8, fecha: '2026-04-01' }),
    mat([], { forma: 'directa', nota: 9, fecha: '2026-05-01' }),
    mat([fin('2026-06-01', 'aprobado', 6)], { forma: 'final', nota: 6, fecha: '2026-06-01' }),
  ] };
  assert.equal(rachaActual(d), 3);
  assert.equal(rachaActual({ materias: [] }), 0);
});

test('racha: el mismo día el aplazo se toma como anterior al aprobado', () => {
  const d: D = { materias: [mat([fin('2026-02-01', 'insuficiente', 2)]), mat([fin('2026-02-01', 'aprobado', 7)])] };
  assert.equal(rachaActual(d), 1);
});

test('el texto alternativo resume solo lo visible', () => {
  const t = calcularTuAnio({ materias: [apr(8, '2026-03-10'), pend] }, { materias: [mat([fin('2026-03-10', 'aprobado', 8)])] }, 2026);
  const todo = textoAlternativo(t, 'Ingeniería en Sistemas', TODOS_VISIBLES);
  assert.match(todo, /Tu año en Regu 2026\. Ingeniería en Sistemas\./);
  assert.match(todo, /1 este año · 1 de 2/);
  assert.match(todo, /Avance de la carrera: 50 %/);
  assert.match(todo, /Mejor nota del año: 8,00/);
  assert.match(todo, /1 final aprobado seguido/);
  const poco = textoAlternativo(t, 'X', { ...TODOS_VISIBLES, promedio: false, racha: false, mejorNota: false });
  assert.doesNotMatch(poco, /Promedio|Racha|Mejor nota/);
});
