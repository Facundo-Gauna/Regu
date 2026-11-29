import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nombreRespaldo } from '../src/datos/backup.ts';
import { usuario } from './ayuda.ts';

test('nombre del respaldo: indicativo y largo, con plan, ingreso, fecha y hora', () => {
  const d = usuario([], { perfil: { planId: 'utn-frvm-isi-2023', calendarioId: 'x', anioIngreso: 2024 } });
  assert.equal(nombreRespaldo(d, new Date(2026, 10, 29, 9, 5)), 'regu-respaldo_utn-frvm-isi-2023_ingreso-2024_2026-11-29_0905.json');
  // Caracteres raros en el id no rompen el nombre del archivo
  const raro = usuario([], { perfil: { planId: 'Plan/ISI 2023', calendarioId: 'x', anioIngreso: 2025 } });
  assert.equal(nombreRespaldo(raro, new Date(2027, 0, 2, 23, 59)), 'regu-respaldo_plan-isi-2023_ingreso-2025_2027-01-02_2359.json');
});
