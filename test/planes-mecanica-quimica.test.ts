import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validarPlan } from '../src/datos/validar.ts';
import { carreraPropia } from '../src/vista/oferta.ts';
import type { Plan } from '../src/motor/tipos.ts';

const leer = (ruta: string) => JSON.parse(readFileSync(new URL(ruta, import.meta.url), 'utf8')) as Plan;
const mecanica = () => leer('../datos/planes/utn-frvm-mecanica-2023.json');
const quimica = () => leer('../datos/planes/utn-frvm-quimica-2023.json');

const porNumero = (plan: Plan, n: number) => {
  const m = plan.materias.find(x => x.numero === n);
  assert.ok(m, `falta el nº ${n}`);
  return m;
};
const ids = (plan: Plan, ns: number[]) => ns.map(n => porNumero(plan, n).id);
/** Correlativas como se leen en el PDF: cursada, aprobada y «P/RENDIR Aprobada». */
const fila = (plan: Plan, cursada: number[], aprobada: number[], rendir: number[]) => ({
  cursar: { regularizadas: ids(plan, cursada), aprobadas: ids(plan, aprobada) },
  rendir: { aprobadas: ids(plan, rendir) },
});
const porNivel = (plan: Plan) => [1, 2, 3, 4, 5].map(n => plan.materias.filter(m => m.nivel === n).map(m => m.numero));
const rango = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const conDudas = (x: { verificar?: string[] }) => (x.verificar ?? []).length > 0;

test('S1 Mecánica 2023 y Química 2023 validan con 0 errores', () => {
  assert.deepEqual(validarPlan(mecanica()).errores, []);
  assert.deepEqual(validarPlan(quimica()).errores, []);
});

test('S1 Mecánica 2023: 40 materias en 5 niveles, Física III electiva, paquetes de 4.º y 5.º y PPS', () => {
  const p = mecanica();
  assert.equal(p.id, 'utn-frvm-mecanica-2023');
  assert.equal(p.carrera.nombre, 'Ingeniería Mecánica');
  assert.equal(carreraPropia(p), 'Mecánica');
  assert.equal(p.niveles, 5);
  assert.deepEqual(porNivel(p), [rango(1, 8), rango(9, 16), rango(17, 25), rango(26, 33), rango(34, 40)]);
  assert.deepEqual(p.paquetesElectivas.map(x => [x.nivel, x.horasExigidas]), [[4, null], [5, null]]);
  assert.ok(p.paquetesElectivas.every(conDudas));
  assert.deepEqual(p.electivas.map(e => [e.id, e.nombre, e.numero ?? null, e.regimen]), [['fisica-iii', 'Física III', null, 'anual']]);
  assert.deepEqual(p.electivas[0]!.correlativas, fila(p, [12, 13], [2], [2, 12, 13]));
  assert.ok(conDudas(p.electivas[0]!));
  assert.deepEqual(p.titulos.map(t => t.tipo), ['final']);
});

test('S1 Mecánica 2023: régimen 1C/2C/anual hasta el 25; de 26 a 40 sin especificar y a verificar', () => {
  const p = mecanica();
  const regimenes = p.materias.filter(m => m.numero! <= 25).map(m => m.regimen);
  assert.deepEqual(regimenes, [
    '1C', '2C', '1C', '2C', 'anual', 'anual', 'anual', '2C',
    '2C', 'anual', 'anual', '1C', 'anual', 'anual', 'anual', 'anual',
    ...Array(9).fill('anual'),
  ]);
  for (const m of p.materias.filter(x => x.numero! >= 26)) {
    assert.equal(m.regimen, null, m.id);
    assert.ok(conDudas(m), m.id);
  }
});

test('S1 Mecánica 2023: correlativas con la columna «P/RENDIR Aprobada» propia', () => {
  const p = mecanica();
  assert.deepEqual(porNumero(p, 1).correlativas, fila(p, [], [], []));
  assert.deepEqual(porNumero(p, 16).correlativas, fila(p, [], [], []));
  assert.deepEqual(porNumero(p, 21).correlativas, fila(p, [9, 10, 11], [4, 6, 7, 8], [9, 10, 11]));
  assert.deepEqual(porNumero(p, 27).correlativas, fila(p, [9, 11, 18, 19, 23], [2, 10, 12], [9, 11, 18, 19, 23]));
  assert.deepEqual(porNumero(p, 36).correlativas, fila(p, [20, 28, 30, 31, 32], [10, 14, 17], [20, 28, 30, 31, 32]));
  assert.deepEqual(porNumero(p, 39).correlativas, fila(p, [20, 26, 27], [11, 13, 18, 19], [20, 26, 27]));
  assert.deepEqual(porNumero(p, 40).correlativas, {
    cursar: { regularizadas: ids(p, [27, 29, 31, 32]), aprobadas: ids(p, [18, 19, 20, 21]) },
    rendir: { aprobadas: 'todas' },
  });
  assert.ok(porNumero(p, 40).verificar!.some(v => v.includes('TODAS')));
});

test('S1 Mecánica 2023: Inglés II pide 16 aprobada para cursar y nada para rendir, a verificar', () => {
  const p = mecanica();
  assert.deepEqual(porNumero(p, 25).correlativas, fila(p, [], [16], []));
  assert.ok(porNumero(p, 25).verificar!.some(v => v.includes('16')));
});

test('S1 Mecánica 2023: la PPS lleva las correlativas del plan y nada para rendir', () => {
  const p = mecanica();
  assert.equal(p.requisitos.length, 1);
  const pps = p.requisitos[0]!;
  assert.deepEqual([pps.tipo, pps.nombre, pps.nivel, pps.numero, pps.horas], ['pps', 'Práctica Profesional Supervisada', 5, null, null]);
  assert.deepEqual(pps.correlativas, fila(p, [27, 29, 31, 32], [18, 19, 20, 21], []));
  assert.ok(conDudas(pps));
});

test('S1 Química 2023: 41 materias; Inglés I es la 16 en 1.º e Inglés II la 26 en 2.º', () => {
  const p = quimica();
  assert.equal(p.id, 'utn-frvm-quimica-2023');
  assert.equal(p.carrera.nombre, 'Ingeniería Química');
  assert.equal(carreraPropia(p), 'Química');
  assert.equal(p.niveles, 5);
  assert.deepEqual(porNivel(p), [[...rango(1, 7), 16], [...rango(8, 14), 26], [15, ...rango(17, 25)], rango(27, 34), rango(35, 41)]);
  assert.equal(porNumero(p, 16).id, 'ingles-i');
  assert.equal(porNumero(p, 26).id, 'ingles-ii');
  assert.deepEqual(p.paquetesElectivas.map(x => [x.nivel, x.horasExigidas]), [[4, null], [5, null]]);
  assert.ok(p.paquetesElectivas.every(conDudas));
  assert.equal(p.electivas.length, 0);
  assert.deepEqual(p.titulos.map(t => t.tipo), ['final']);
});

test('S1 Química 2023: régimen de las 41 materias; Ingeniería y Sociedad es del 2C', () => {
  const p = quimica();
  const esperado: Record<string, number[]> = {
    anual: [1, 7, 9, 16, 17, 19, 23, 26, 27, 41],
    '1C': [3, 4, 10, 11, 12, 15, 18, 24, 25, 28, 29, 30, 33, 35, 36, 38, 40],
    '2C': [2, 5, 6, 8, 13, 14, 20, 21, 22, 31, 32, 34, 37, 39],
  };
  for (const [regimen, numeros] of Object.entries(esperado)) {
    assert.deepEqual(p.materias.filter(m => m.regimen === regimen).map(m => m.numero!).sort((a, b) => a - b), numeros, regimen);
  }
  assert.equal(porNumero(p, 2).id, 'ingenieria-y-sociedad');
});

test('S1 Química 2023: correlativas con la columna «P/RENDIR Aprobada» propia', () => {
  const p = quimica();
  assert.deepEqual(porNumero(p, 8).correlativas, fila(p, [], [], []));
  assert.deepEqual(porNumero(p, 26).correlativas, fila(p, [16], [], [16]));
  assert.deepEqual(porNumero(p, 17).correlativas, fila(p, [6, 7, 8, 9, 13], [1, 3, 4], [6, 7, 8, 9, 13]));
  assert.deepEqual(porNumero(p, 27).correlativas, fila(p, [17, 19], [7, 8, 9, 12, 26], [17, 19]));
  assert.deepEqual(porNumero(p, 37).correlativas, fila(p, [25, 28, 31, 32], [15, 17, 23], [25, 28, 31, 32]));
  assert.deepEqual(porNumero(p, 41).correlativas, {
    cursar: { regularizadas: ids(p, [27, 28, 29, 31, 32, 34]), aprobadas: ids(p, [17, 21, 22, 25, 30]) },
    rendir: { aprobadas: 'todas' },
  });
});

test('S1 Química 2023: «1-2-6-1» de Química Aplicada se carga como 1, 2 y 6, a verificar', () => {
  const p = quimica();
  assert.deepEqual(porNumero(p, 25).correlativas, fila(p, [9, 11, 13, 14], [1, 2, 6], [9, 11, 13, 14]));
  assert.ok(porNumero(p, 25).verificar!.some(v => v.includes('1-2-6-1')));
});

test('S1 Química 2023: la PPS tiene «-» en todo: sin correlativas ni horas, a verificar', () => {
  const p = quimica();
  assert.equal(p.requisitos.length, 1);
  const pps = p.requisitos[0]!;
  assert.deepEqual([pps.tipo, pps.nivel, pps.numero, pps.horas], ['pps', 5, null, null]);
  assert.deepEqual(pps.correlativas, fila(p, [], [], []));
  assert.ok(conDudas(pps));
});

test('S1 las materias que ya están en otro plan reutilizan su id', () => {
  const m = mecanica();
  assert.deepEqual(ids(m, [1, 2, 3, 4, 5, 7, 8, 12, 13, 16, 25]), [
    'analisis-matematico-i', 'quimica-general', 'algebra-y-geometria-analitica', 'fisica-i', 'ingenieria-y-sociedad',
    'sistemas-de-representacion', 'fundamentos-de-informatica', 'analisis-matematico-ii', 'fisica-ii', 'ingles-i', 'ingles-ii',
  ]);
  const q = quimica();
  assert.deepEqual(ids(q, [2, 3, 4, 5, 7, 8, 10, 12, 13, 15, 16, 26, 30]), [
    'ingenieria-y-sociedad', 'algebra-y-geometria-analitica', 'analisis-matematico-i', 'fisica-i', 'sistemas-de-representacion',
    'fundamentos-de-informatica', 'probabilidad-y-estadistica', 'analisis-matematico-ii', 'fisica-ii', 'legislacion', 'ingles-i',
    'ingles-ii', 'economia',
  ]);
});
