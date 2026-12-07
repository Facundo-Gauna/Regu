import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nombreParaCompartir, resultadoCompartir, TIPO_PARA_COMPARTIR } from '../src/vista/compartir.ts';

test('compartir: Chrome en Android rechaza .json y application/json, así que se comparte como texto plano', () => {
  assert.equal(TIPO_PARA_COMPARTIR, 'text/plain');
  assert.equal(nombreParaCompartir('regu-respaldo_utn-frvm-isi-2023_ingreso-2026_2026-12-07_0017.json'), 'regu-respaldo_utn-frvm-isi-2023_ingreso-2026_2026-12-07_0017.txt');
  // Un nombre que no termina en .json no se toca de más
  assert.equal(nombreParaCompartir('otro.txt'), 'otro.txt');
});

test('compartir: cómo terminó decide qué se le muestra a la persona', () => {
  assert.deepEqual(resultadoCompartir(null), { estado: 'listo' });
  assert.deepEqual(resultadoCompartir({ name: 'AbortError' }), { estado: 'cancelado' });
  const r = resultadoCompartir({ name: 'NotAllowedError', message: 'Permission denied' });
  assert.equal(r.estado, 'error');
  assert.match((r as { mensaje: string }).mensaje, /Descargar backup/);
  assert.equal(resultadoCompartir({ name: 'TypeError' }).estado, 'error');
  assert.equal(resultadoCompartir(undefined, false).estado, 'no-soportado');
});
