import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validarPlan } from '../src/datos/validar.ts';
import { carreraPropia } from '../src/vista/oferta.ts';
import { catalogoDe, crearRegistro, referenciaDe, type EntradaPlan } from '../src/datos/planes.ts';
import type { Plan } from '../src/motor/tipos.ts';

const leer = (ruta: string) => JSON.parse(readFileSync(new URL(ruta, import.meta.url), 'utf8')) as Plan;
const civil = leer('../datos/planes/utn-frvm-civil-2023.json');
const industrial = leer('../datos/planes/utn-frvm-industrial-2023.json');

// La lista REAL de la app se lee de src/app/registro-planes.ts (usa imports de JSON del bundler, no importable en Node).
const raiz = (ruta: string) => new URL(`../${ruta}`, import.meta.url);
const fuente = readFileSync(raiz('src/app/registro-planes.ts'), 'utf8');
const rutas = new Map([...fuente.matchAll(/^import (\w+) from '\.\.\/\.\.\/(datos\/[^']+\.json)';$/gm)].map(m => [m[1]!, m[2]!]));
const leerRuta = (v: string | undefined): unknown => (v === undefined ? undefined : JSON.parse(readFileSync(raiz(rutas.get(v) ?? assert.fail(`sin import para ${v}`)), 'utf8')));
const bloque = fuente.slice(fuente.indexOf('const ENTRADAS'), fuente.indexOf('];', fuente.indexOf('const ENTRADAS')));
const entradas: EntradaPlan[] = bloque.split('\n').filter(l => l.includes('id:')).map(l => {
  const m = l.match(/\{ id: '([^']+)', plan: (\w+)(?:, reglas: (\w+))?(?:, oferta: (\w+))? \},?\s*$/) ?? assert.fail(`línea de ENTRADAS ilegible: ${l}`);
  return { id: m[1]!, plan: leerRuta(m[2]), reglas: leerRuta(m[3]), oferta: leerRuta(m[4]) };
});
const calendario = JSON.parse(readFileSync(raiz('datos/calendarios/utn-frvm-2026-27.json'), 'utf8'));
const registro = crearRegistro(entradas, calendario);
const catalogoPlanes = catalogoDe(registro);

const porNumero = (plan: Plan, n: number) => {
  const m = plan.materias.find(x => x.numero === n);
  assert.ok(m, `falta el nº ${n}`);
  return m;
};
const ids = (plan: Plan, ns: number[]) => ns.map(n => porNumero(plan, n).id);

test('S4 Civil 2023 y Industrial 2023 validan con 0 errores', () => {
  assert.deepEqual(validarPlan(civil).errores, []);
  assert.deepEqual(validarPlan(industrial).errores, []);
});

test('S4 Civil 2023: 41 materias en 6 niveles, paquetes de electivas de 3.º a 5.º y PPS', () => {
  assert.equal(civil.id, 'utn-frvm-civil-2023');
  assert.equal(civil.niveles, 6);
  assert.equal(civil.materias.length, 41);
  assert.deepEqual(civil.materias.map(m => m.numero), Array.from({ length: 41 }, (_, i) => i + 1));
  assert.deepEqual(civil.paquetesElectivas.map(p => p.nivel), [3, 4, 5]);
  assert.equal(civil.electivas.length, 0);
  assert.equal(civil.requisitos.length, 1);
  assert.equal(civil.requisitos[0]!.tipo, 'pps');
  assert.deepEqual(civil.titulos.map(t => t.tipo), ['final']);
  assert.equal(porNumero(civil, 41).nombre, 'Proyecto Final (E.I)');
  assert.equal(porNumero(civil, 41).nivel, 6);
  assert.equal(porNumero(civil, 26).nivel, 4);
  assert.equal(porNumero(civil, 33).nivel, 5);
});

test('S4 Civil 2023: régimen solo en 1 a 8; el resto sin especificar y a verificar', () => {
  assert.equal(porNumero(civil, 1).regimen, '1C');
  assert.equal(porNumero(civil, 5).regimen, '2C');
  for (const m of civil.materias.filter(x => x.numero! >= 9)) {
    assert.equal(m.regimen, null, m.id);
    assert.ok((m.verificar ?? []).length > 0, m.id);
  }
});

test('S4 Civil 2023: correlativas del PDF (Hidráulica nº 20, Proyecto Final nº 41)', () => {
  assert.deepEqual(porNumero(civil, 20).correlativas, {
    cursar: { regularizadas: ids(civil, [9, 10, 11, 13, 14]), aprobadas: ids(civil, [1, 2, 5, 7, 8]) },
    rendir: { aprobadas: ids(civil, [9, 10, 11, 13, 14]) },
  });
  assert.deepEqual(porNumero(civil, 41).correlativas.cursar, {
    regularizadas: ids(civil, [26, 27, 28, 29, 30, 31, 32]),
    aprobadas: ids(civil, [15, 16, 17, 18, 19, 20, 22, 23, 24, 25]),
  });
  assert.deepEqual(porNumero(civil, 1).correlativas.cursar, { regularizadas: [], aprobadas: [] });
});

test('S4 Industrial 2023: 42 materias en 5 niveles, sin electivas y la PPS como requisito', () => {
  assert.equal(industrial.id, 'utn-frvm-industrial-2023');
  assert.equal(industrial.niveles, 5);
  assert.equal(industrial.materias.length, 42);
  assert.equal(industrial.paquetesElectivas.length, 0);
  assert.equal(industrial.electivas.length, 0);
  assert.equal(industrial.requisitos.length, 1);
  assert.equal(industrial.requisitos[0]!.tipo, 'pps');
  assert.equal(industrial.requisitos[0]!.nombre, 'Práctica Profesional Supervisada');
  assert.ok(industrial.materias.every(m => m.regimen === null && (m.verificar ?? []).length > 0));
  assert.equal(porNumero(industrial, 42).nombre, 'Proyecto Final');
  assert.equal(porNumero(industrial, 42).nivel, 5);
  // El título intermedio no se carga: ninguna fuente dice qué materias pide, y un nivel supuesto mostraría un avance inventado
  assert.deepEqual(industrial.titulos.map(x => x.tipo), ['final']);
  assert.ok(industrial.titulos[0]!.verificar?.some(x => x.includes('título intermedio')));
});

test('S4 Industrial 2023: correlativas del PDF (Costos nº 17, Álgebra nº 7, Proyecto Final nº 42)', () => {
  assert.deepEqual(porNumero(industrial, 17).correlativas, {
    cursar: { regularizadas: ids(industrial, [10, 14]), aprobadas: ids(industrial, [1, 4, 5, 7, 8]) },
    rendir: { aprobadas: ids(industrial, [10, 14]) },
  });
  assert.deepEqual(porNumero(industrial, 42).correlativas.cursar, {
    regularizadas: ids(industrial, [25, 26, 27, 28, 30, 31]),
    aprobadas: ids(industrial, [18, 19, 20, 21, 22, 23, 24, 33]),
  });
  assert.deepEqual(porNumero(industrial, 35).correlativas.cursar, { regularizadas: [], aprobadas: ids(industrial, [10]) });
  assert.deepEqual(porNumero(industrial, 7).correlativas.cursar, { regularizadas: [], aprobadas: [] });
});

test('S4 el registro ofrece los dos planes y el nombre corto de la carrera es Civil / Industrial', () => {
  const idsOfrecidos = registro.planes.map(p => p.id);
  assert.ok(idsOfrecidos.includes('utn-frvm-civil-2023'));
  assert.ok(idsOfrecidos.includes('utn-frvm-industrial-2023'));
  assert.deepEqual(registro.excluidos, []);
  assert.equal(catalogoPlanes.buscar('utn-frvm-civil-2023')?.carrera.nombre, 'Ingeniería Civil');
  assert.equal(catalogoPlanes.buscar('utn-frvm-industrial-2023')?.carrera.nombre, 'Ingeniería Industrial');
  for (const id of ['utn-frvm-civil-2023', 'utn-frvm-industrial-2023']) {
    const r = referenciaDe(registro, id);
    assert.ok(r.ok && r.plan.id === id);
  }
  assert.equal(carreraPropia(civil), 'Civil');
  assert.equal(carreraPropia(industrial), 'Industrial');
});
