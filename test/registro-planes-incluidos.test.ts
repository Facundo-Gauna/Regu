import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearRegistro, referenciaDe, reglaDePlan, PLAN_POR_DEFECTO, type EntradaPlan } from '../src/datos/planes.ts';
import { validarCalendario, validarPlan } from '../src/datos/validar.ts';

const leer = (ruta: string): unknown => JSON.parse(readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8'));

// La lista REAL de la app: se lee de src/app/registro-planes.ts (no se puede importar en Node porque usa imports de JSON
// del bundler). Se arma de sus `import x from '...json'` y de las líneas de ENTRADAS; si el formato cambia, el test falla.
const fuente = readFileSync(new URL('../src/app/registro-planes.ts', import.meta.url), 'utf8');
const rutas = new Map([...fuente.matchAll(/^import (\w+) from '\.\.\/\.\.\/(datos\/[^']+\.json)';$/gm)].map(m => [m[1]!, m[2]!]));
const bloque = fuente.slice(fuente.indexOf('const ENTRADAS'), fuente.indexOf('];', fuente.indexOf('const ENTRADAS')));
const lineas = bloque.split('\n').filter(l => l.includes('id:'));
const ruta = (v: string | undefined): unknown => (v === undefined ? undefined : leer(rutas.get(v) ?? assert.fail(`sin import para ${v}`)));
const entradas: EntradaPlan[] = lineas.map(l => {
  const m = l.match(/\{ id: '([^']+)', plan: (\w+)(?:, reglas: (\w+))?(?:, oferta: (\w+))? \},?\s*$/) ?? assert.fail(`línea de ENTRADAS ilegible: ${l}`);
  return { id: m[1]!, plan: ruta(m[2]), reglas: ruta(m[3]), oferta: ruta(m[4]) };
});
const calendarioApp = leer(rutas.get(/crearRegistro\(ENTRADAS, (\w+)\)/.exec(fuente)?.[1] ?? '') ?? assert.fail('sin calendario'));
const registro = crearRegistro(entradas, calendarioApp);

test('R3-001 la lista leída de la app tiene los siete planes', () => {
  assert.deepEqual(entradas.map(e => e.id), ['utn-frvm-isi-2023', 'utn-frvm-isi-2008', 'utn-frvm-electronica-2023', 'utn-frvm-civil-2023', 'utn-frvm-industrial-2023', 'utn-frvm-mecanica-2023', 'utn-frvm-quimica-2023']);
});

test('D1 las notas de ISI 2023 son las de antes del cambio: Plan: + Calendario:, sin avisos de la oferta mezclados', () => {
  const plan = leer('datos/planes/utn-frvm-isi-2023.json');
  const antes = [...validarPlan(plan).avisos.map(a => `Plan: ${a}`), ...validarCalendario(calendarioApp).avisos.map(a => `Calendario: ${a}`)];
  const r = referenciaDe(registro, 'utn-frvm-isi-2023');
  assert.ok(r.ok);
  assert.deepEqual(r.avisos, antes);
  assert.ok(Array.isArray(r.avisosOferta));
  for (const a of r.avisosOferta) assert.ok(!r.avisos.includes(a));
});

test('R3-005 las reglas de un perfil de ISI 2008 salen de las reglas de ISI 2008', () => {
  const reglas2008 = registro.planes.find(p => p.id === 'utn-frvm-isi-2008')!.reglas;
  const reglas2023 = registro.planes.find(p => p.id === 'utn-frvm-isi-2023')!.reglas;
  // Las reglas reutilizadas de 2023 son iguales en contenido: se distingue por identidad del objeto del plan de origen.
  const propia = reglas2008[0]!;
  const en2023 = reglas2023.find(r => r.materiaId === propia.materiaId && r.ciclo === propia.ciclo);
  assert.ok(en2023, 'la regla también existe en 2023');
  assert.equal(reglaDePlan(registro, 'utn-frvm-isi-2008', propia.materiaId, propia.ciclo), propia);
  assert.equal(reglaDePlan(registro, 'utn-frvm-isi-2023', propia.materiaId, propia.ciclo), en2023);
  assert.notEqual(propia, en2023);
});

// Civil e Industrial (0.5) y Mecánica y Química (0.6) entran solo con el plan: sus reglas y su oferta todavía no están cargadas.
const SOLO_PLAN = ['utn-frvm-civil-2023', 'utn-frvm-industrial-2023', 'utn-frvm-mecanica-2023', 'utn-frvm-quimica-2023'];

test('S3 la app incluye los siete planes, todos válidos; los tres primeros con sus reglas y su oferta', () => {
  assert.deepEqual(registro.excluidos, []);
  assert.deepEqual(registro.planes.map(p => p.id), ['utn-frvm-isi-2023', 'utn-frvm-isi-2008', 'utn-frvm-electronica-2023', ...SOLO_PLAN]);
  for (const p of registro.planes) {
    const soloPlan = SOLO_PLAN.includes(p.id);
    assert.equal(p.reglas.length > 0, !soloPlan, `${p.id}: reglas`);
    assert.equal(Boolean(p.oferta), !soloPlan, `${p.id}: oferta`);
    assert.ok(!p.avisos.some(a => a.includes('se descartaron')), `${p.id}: ${p.avisos.join(' | ')}`);
  }
});

test('S3 cada perfil usa su plan; el plan por defecto sigue siendo ISI 2023', () => {
  assert.equal(PLAN_POR_DEFECTO, 'utn-frvm-isi-2023');
  for (const id of ['utn-frvm-isi-2008', 'utn-frvm-electronica-2023']) {
    const r = referenciaDe(registro, id);
    assert.ok(r.ok && r.plan.id === id);
  }
  const r = referenciaDe(registro, undefined);
  assert.ok(r.ok && r.plan.id === 'utn-frvm-isi-2023');
});
