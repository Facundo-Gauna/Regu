import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearRegistro, referenciaDe, PLAN_POR_DEFECTO } from '../src/datos/planes.ts';

const leer = (ruta: string): unknown => JSON.parse(readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8'));

// Mismas entradas que src/app/registro-planes.ts (que importa los JSON con el bundler).
const registro = crearRegistro([
  { id: 'utn-frvm-isi-2023', plan: leer('datos/planes/utn-frvm-isi-2023.json'), reglas: leer('datos/reglas/utn-frvm-isi-2026.json'), oferta: leer('datos/oferta/utn-frvm-2026.json') },
  { id: 'utn-frvm-isi-2008', plan: leer('datos/planes/utn-frvm-isi-2008.json'), reglas: leer('datos/reglas/utn-frvm-isi-2008-2026.json'), oferta: leer('datos/oferta/utn-frvm-isi-2008-2026.json') },
  { id: 'utn-frvm-electronica-2023', plan: leer('datos/planes/utn-frvm-electronica-2023.json'), reglas: leer('datos/reglas/utn-frvm-electronica-2026.json'), oferta: leer('datos/oferta/utn-frvm-electronica-2026.json') },
], leer('datos/calendarios/utn-frvm-2026-27.json'));

test('S3 la app incluye ISI 2023, ISI 2008 y Electrónica 2023, todos válidos y con sus reglas', () => {
  assert.deepEqual(registro.excluidos, []);
  assert.deepEqual(registro.planes.map(p => p.id), ['utn-frvm-isi-2023', 'utn-frvm-isi-2008', 'utn-frvm-electronica-2023']);
  for (const p of registro.planes) {
    assert.ok(p.reglas.length > 0, `${p.id} sin reglas`);
    assert.ok(p.oferta, `${p.id} sin oferta`);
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
