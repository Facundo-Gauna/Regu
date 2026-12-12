import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarPlan, validarReglas } from '../src/datos/validar.ts';
import { plan } from './ayuda.ts';
import { readFileSync } from 'node:fs';
import type { Plan } from '../src/motor/tipos.ts';

const clon = <T>(x: T): T => structuredClone(x);
const reglasIsi = JSON.parse(readFileSync(new URL('../datos/reglas/utn-frvm-isi-2026.json', import.meta.url), 'utf8'));
const esquema = JSON.parse(readFileSync(new URL('../datos/esquemas/plan.schema.json', import.meta.url), 'utf8'));

test('S3 datos actuales de ISI 2023 (plan y reglas) siguen sin errores', () => {
  assert.deepEqual(validarPlan(plan).errores, []);
  assert.deepEqual(validarReglas(reglasIsi, plan).errores, []);
});

test('S3 el esquema declara numero en electivas y horasUnidad en requisitos', () => {
  assert.ok(esquema.$defs.electiva.properties.numero);
  assert.deepEqual(esquema.$defs.requisito.properties.horasUnidad.enum, ['reloj', 'catedra']);
});

test('S3 electiva con número repetido con una materia es error', () => {
  const p = clon(plan);
  const n = p.materias[0]!.numero!;
  (p.electivas[0] as { numero?: number }).numero = n;
  const { errores } = validarPlan(p);
  assert.equal(errores.length, 1, errores.join('\n'));
  assert.match(errores[0]!, new RegExp(`número ${n} repetido`));
});

test('S3 número repetido es solo aviso si todos los ítems tienen verificar', () => {
  const p = clon(plan);
  const n = 900;
  (p.electivas[0] as { numero?: number }).numero = n;
  (p.electivas[1] as { numero?: number }).numero = n;
  p.electivas[0]!.verificar = ['duda'];
  p.electivas[1]!.verificar = ['duda'];
  let v = validarPlan(p);
  assert.deepEqual(v.errores, []);
  assert.ok(v.avisos.some(a => a.includes(`número ${n} repetido`) && a.includes(p.electivas[0]!.id) && a.includes(p.electivas[1]!.id)));
  p.electivas[1]!.verificar = [];
  v = validarPlan(p);
  assert.equal(v.errores.length, 1);
});

test('S3 horasUnidad solo acepta reloj o catedra', () => {
  const p = clon(plan);
  const req = p.requisitos[0]! as { horasUnidad?: unknown };
  req.horasUnidad = 'reloj';
  assert.deepEqual(validarPlan(p).errores, []);
  req.horasUnidad = 'catedra';
  assert.deepEqual(validarPlan(p).errores, []);
  req.horasUnidad = 'minutos';
  const { errores } = validarPlan(p);
  assert.equal(errores.length, 1);
  assert.match(errores[0]!, /horasUnidad 'minutos' inválida/);
});

test('S3 reglas: planId distinto del plan es error', () => {
  const { errores } = validarReglas({ ...reglasIsi, planId: 'otro-plan' }, plan as Plan);
  assert.equal(errores.length, 1);
  assert.match(errores[0]!, /planId 'otro-plan' no es el plan 'utn-frvm-isi-2023'/);
});

test('S3 reglas: materiaId de una electiva del plan es válido', () => {
  const e = plan.electivas[0]!.id;
  const archivo = { ...reglasIsi, reglas: [{ ...reglasIsi.reglas[0], materiaId: e }] };
  assert.deepEqual(validarReglas(archivo, plan).errores, []);
  const mala = { ...reglasIsi, reglas: [{ ...reglasIsi.reglas[0], materiaId: 'no-existe-nada' }] };
  assert.match(validarReglas(mala, plan).errores.join(), /no está en el plan/);
});
