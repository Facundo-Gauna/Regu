import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MENSAJE_SIN_COPIAS, opcionesParaCargar } from '../src/vista/drive.ts';
import type { CopiaDrive } from '../src/datos/drive.ts';

const copia = (id: string, modificado: string, clave: string, extra: Partial<CopiaDrive> = {}): CopiaDrive => ({ id, nombre: `${id}.json`, modificado, clave, ...extra });

test('cargar desde Drive: sin copias hay un mensaje claro y ninguna opción', () => {
  assert.deepEqual(opcionesParaCargar([]), []);
  assert.equal(MENSAJE_SIN_COPIAS, 'No encontramos copias de Regu en este Drive.');
});

test('cargar desde Drive: la más nueva primero, con plan, ingreso y fecha de Drive', () => {
  const o = opcionesParaCargar([
    copia('a', '2026-03-01T12:00:00Z', 'utn-frvm-isi-2023_ingreso-2022'),
    copia('b', '2026-05-02T15:30:00Z', 'utn-frvm-isi-2023_ingreso-2024'),
  ]);
  assert.deepEqual(o.map(x => x.id), ['b', 'a']);
  assert.equal(o[0]!.plan, 'utn-frvm-isi-2023');
  assert.equal(o[0]!.ingreso, '2024');
  assert.match(o[0]!.titulo, /utn-frvm-isi-2023.*ingreso 2024/i);
  assert.match(o[0]!.fecha, /^\d\d\/\d\d\/2026 \d\d:\d\d$/);
  assert.equal(o[0]!.cargable, true);
  assert.equal(o[0]!.aviso, undefined);
});

test('cargar desde Drive: sin clave se deduce del nombre; si no, se muestra el nombre', () => {
  const o = opcionesParaCargar([
    copia('x', '2026-05-02T10:00:00Z', '', { nombre: 'regu-respaldo_utn-frvm-isi-2023_ingreso-2021_2026-05-01_1010.json' }),
    copia('y', '2026-05-01T10:00:00Z', '', { nombre: 'otra-cosa.json' }),
  ]);
  assert.equal(o[0]!.plan, 'utn-frvm-isi-2023');
  assert.equal(o[0]!.ingreso, '2021');
  assert.equal(o[1]!.plan, undefined);
  assert.equal(o[1]!.titulo, 'otra-cosa.json');
});

test('cargar desde Drive: una copia de más de 10 MB no se puede cargar y dice por qué', () => {
  const o = opcionesParaCargar([copia('g', '2026-05-02T10:00:00Z', 'p_ingreso-2024', { tamano: 10 * 1024 * 1024 + 1 })]);
  assert.equal(o[0]!.cargable, false);
  assert.match(o[0]!.aviso!, /10 MB/);
  assert.equal(opcionesParaCargar([copia('h', '2026-05-02T10:00:00Z', 'p_ingreso-2024', { tamano: 10 * 1024 * 1024 })])[0]!.cargable, true);
});
