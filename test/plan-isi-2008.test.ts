import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validarPlan, validarReglas } from '../src/datos/validar.ts';
import { plan as plan2023 } from './ayuda.ts';
import type { Plan } from '../src/motor/tipos.ts';

const leer = (ruta: string) => JSON.parse(readFileSync(new URL(ruta, import.meta.url), 'utf8'));
const plan: Plan = leer('../datos/planes/utn-frvm-isi-2008.json');
const reglas = leer('../datos/reglas/utn-frvm-isi-2008-2026.json');

type Item = Plan['materias'][number];
const todos = (): Item[] => [...plan.materias, ...(plan.electivas as unknown as Item[]), ...(plan.requisitos as unknown as Item[])];
const porNumero = (n: number): Item => {
  const it = todos().find(x => (x as { numero?: number | null }).numero === n);
  assert.ok(it, `no existe el ítem número ${n}`);
  return it;
};
const ids = (ns: number[]) => ns.map(n => porNumero(n).id);

/** Lee la fila del PDF: [número, nivel, régimen, cursada, aprobada, rendir]. */
function fila(n: number, nivel: number, regimen: string | null, cursada: number[], aprobada: number[], rendir: number[] | 'todas') {
  const it = porNumero(n);
  if ('nivel' in it) assert.equal(it.nivel, nivel, `nivel de ${n}`);
  else assert.deepEqual((it as unknown as { paquetesSugeridos: string[] }).paquetesSugeridos, [`electivas-nivel-${nivel}`], `paquete de ${n}`);
  assert.equal(it.regimen, regimen, `régimen de ${n}`);
  assert.deepEqual(it.correlativas.cursar.regularizadas, ids(cursada), `cursadas de ${n}`);
  assert.deepEqual(it.correlativas.cursar.aprobadas, ids(aprobada), `aprobadas para cursar de ${n}`);
  assert.deepEqual(it.correlativas.rendir.aprobadas, rendir === 'todas' ? 'todas' : ids(rendir), `rendir de ${n}`);
}

test('S3 ISI 2008: plan y reglas sin errores', () => {
  assert.equal(plan.id, 'utn-frvm-isi-2008');
  assert.equal(plan.anioPlan, 2008);
  assert.deepEqual(validarPlan(plan).errores, []);
  assert.equal(reglas.planId, plan.id);
  assert.deepEqual(validarReglas(reglas, plan).errores, []);
});

test('S3 ISI 2008: misma carrera que ISI 2023 y 5 niveles', () => {
  assert.deepEqual(plan.carrera, plan2023.carrera);
  assert.equal(plan.niveles, 5);
  assert.equal(plan.materias.length, 35);
  assert.equal(plan.electivas.length, 9);
});

test('S3 ISI 2008 nivel 1: sin correlativas ni régimen', () => {
  for (let n = 1; n <= 8; n++) fila(n, 1, null, [], [], []);
  assert.equal(porNumero(3).nombre, 'Matemática Discreta');
  assert.equal(porNumero(4).nombre, 'Sistemas y Organizaciones');
});

test('S3 ISI 2008 nivel 2', () => {
  fila(9, 2, null, [], [], []);
  fila(10, 2, null, [1, 2], [], [1, 2]);
  fila(11, 2, null, [1, 7], [], [1, 7]);
  fila(12, 2, null, [4, 5], [], [4, 5]);
  fila(15, 2, null, [3, 5, 6], [], [3, 5, 6]);
  fila(16, 2, null, [], [], []);
});

test('S3 ISI 2008 nivel 3', () => {
  fila(17, 3, null, [1, 2], [], [1, 2]);
  fila(18, 3, null, [12, 14], [3, 4, 5], [12, 14]);
  fila(19, 3, null, [6, 10, 11], [1, 2, 7], [6, 10, 11]);
  fila(21, 3, null, [12, 13, 14], [3, 4, 5], [12, 13, 14]);
  fila(23, 3, null, [12], [4, 5], [12]);
  fila(24, 3, null, [], [8], []);
});

test('S3 ISI 2008 nivel 4', () => {
  fila(25, 4, '1C', [15, 19], [3, 5, 6, 10, 11], [15, 19]);
  fila(26, 4, 'anual', [15, 18, 23], [6, 8, 12, 14], [15, 18, 23]);
  fila(28, 4, '2C', [17, 20], [10], [17, 20]);
  fila(29, 4, '2C', [17, 18, 21], [12, 13, 14], [17, 18, 21]);
  fila(30, 4, '2C', [9, 20], [10, 11], [9, 20]);
  fila(31, 4, '1C', [12, 22], [4, 5], [12, 22]);
});

test('S3 ISI 2008 nivel 5', () => {
  fila(32, 5, 'anual', [25, 26, 29, 31], [15, 16, 17, 18, 19, 21, 22, 23, 24], 'todas');
  fila(33, 5, '1C', [27, 28], [17, 18, 20], [27, 28]);
  fila(34, 5, '1C', [26, 27], [15, 17, 18, 20, 23], [26, 27]);
  fila(35, 5, '2C', [26, 27, 28], [15, 17, 18, 20, 23], [26, 27, 28]);
});

test('S3 ISI 2008 electivas 39–48 con su número y correlativas', () => {
  const nums = plan.electivas.map(e => (e as unknown as { numero: number }).numero).sort((a, b) => a - b);
  assert.deepEqual(nums, [39, 40, 41, 42, 44, 45, 46, 47, 48]);
  fila(40, 4, '2C', [18, 21], [], [18, 21]);
  fila(41, 4, '1C', [18], [], [18]);
  fila(42, 5, '2C', [25], [], [25]);
  fila(44, 5, '2C', [29, 39], [], [29, 39]);
  fila(45, 5, '1C', [25], [], [25]);
  fila(46, 5, '2C', [21, 40], [], [21, 40]);
  fila(47, 5, '1C', [29, 39], [], [29, 39]);
  fila(48, 5, '2C', [39], [], [39]);
});

test('S3 ISI 2008 electiva 39: «36 - 37» no existen en el plan, queda sin correlativas y con verificar', () => {
  const e = porNumero(39);
  assert.equal(e.id, 'programacion-avanzada');
  assert.deepEqual((e as unknown as { paquetesSugeridos: string[] }).paquetesSugeridos, ['electivas-nivel-4']);
  assert.equal(e.regimen, '2C');
  assert.deepEqual(e.correlativas, { cursar: { regularizadas: [], aprobadas: [] }, rendir: { aprobadas: [] } });
  assert.ok((e.verificar ?? []).length > 0);
});

test('S3 ISI 2008 requisitos: Habilitación Profesional y Práctica Supervisada', () => {
  const hab = plan.requisitos.find(r => r.numero === 49)!;
  assert.equal(hab.tipo, 'habilitacion');
  assert.equal(hab.nivel, 4);
  assert.deepEqual(hab.correlativas, { cursar: { regularizadas: [], aprobadas: [] }, rendir: { aprobadas: [] } });
  const pps = plan.requisitos.find(r => r.numero === 50)!;
  assert.equal(pps.tipo, 'pps');
  assert.equal(pps.nivel, 5);
  assert.deepEqual(pps.correlativas.cursar.regularizadas, ids([25, 26, 29, 31]));
  assert.deepEqual(pps.correlativas.cursar.aprobadas, ids([15, 16, 17, 18, 19, 21, 22, 23, 24]));
  assert.deepEqual(pps.correlativas.rendir.aprobadas, []);
});

test('S3 ISI 2008: las materias iguales a 2023 comparten id y nombre', () => {
  const comunes = [
    [1, 'analisis-matematico-1'], [2, 'algebra-geometria-analitica'], [5, 'algoritmos-estructuras-datos'],
    [6, 'arquitectura-computadoras'], [7, 'fisica-1'], [8, 'ingles-1'], [10, 'analisis-matematico-2'],
    [11, 'fisica-2'], [13, 'sintaxis-semantica-lenguajes'], [14, 'paradigmas-programacion'],
    [15, 'sistemas-operativos'], [22, 'ingenieria-sociedad'], [23, 'economia'], [24, 'ingles-2'],
    [27, 'investigacion-operativa'], [28, 'simulacion'], [31, 'legislacion'], [32, 'proyecto-final'],
    [33, 'inteligencia-artificial'], [35, 'sistemas-gestion'],
  ] as const;
  const t23 = new Map([...plan2023.materias, ...plan2023.electivas].map(m => [m.id, m.nombre]));
  for (const [n, id] of comunes) {
    const m = porNumero(n);
    assert.equal(m.id, id);
    assert.equal(t23.get(id), m.nombre, `nombre de ${id}`);
  }
  // Las electivas (PDF con nombres abreviados) comparten id con las de 2023.
  const e23 = new Set(plan2023.electivas.map(e => e.id));
  for (const e of plan.electivas) assert.ok(e23.has(e.id), `electiva ${e.id} sin id 2023`);
  assert.ok(plan.electivas.some(e => e.id === 'testing-software'));
  // Materias propias del 2008 no reutilizan el id de otra materia del 2023.
  const t23ids = new Set(plan2023.materias.map(m => m.id));
  for (const n of [3, 4, 9, 12, 16, 18, 19, 20, 21, 25, 26, 29, 30, 34]) {
    assert.ok(!t23ids.has(porNumero(n).id), `id propio para ${n}`);
  }
});

test('S3 ISI 2008 reglas: solo materias del plan y copiadas de las de 2026', () => {
  const r26 = leer('../datos/reglas/utn-frvm-isi-2026.json');
  const idsPlan = new Set(todos().map(m => m.id));
  assert.ok(reglas.reglas.length > 0);
  for (const r of reglas.reglas) {
    assert.ok(idsPlan.has(r.materiaId), r.materiaId);
    assert.deepEqual(r, r26.reglas.find((x: { materiaId: string }) => x.materiaId === r.materiaId));
  }
});
