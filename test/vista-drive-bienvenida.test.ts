import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compararCopia, decidirGuardado, mensajeErrorDrive, MENSAJE_SIN_COPIAS, opcionesParaCargar } from '../src/vista/drive.ts';
import { leerBackupTexto } from '../src/datos/backup.ts';
import { plan } from './ayuda.ts';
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

test('cargar desde Drive: el plan se muestra con su nombre; un id desconocido se muestra tal cual', () => {
  const nombre = (id: string) => (id === 'utn-frvm-isi-2023' ? 'Ingeniería en Sistemas de Información · Plan 2023' : undefined);
  const o = opcionesParaCargar([
    copia('a', '2026-05-02T10:00:00Z', 'utn-frvm-isi-2023_ingreso-2024'),
    copia('b', '2026-05-01T10:00:00Z', 'otro-plan_ingreso-2020'),
  ], nombre);
  assert.equal(o[0]!.titulo, 'Ingeniería en Sistemas de Información · Plan 2023 · Ingreso 2024');
  assert.equal(o[0]!.plan, 'utn-frvm-isi-2023');
  assert.equal(o[1]!.titulo, 'Plan otro-plan · Ingreso 2020');
});

test('cargar desde Drive: fechas inválidas van al final, por nombre, y se muestran como «fecha desconocida»', () => {
  const o = opcionesParaCargar([
    copia('z', 'basura', 'p_ingreso-2024', { nombre: 'z.json' }),
    copia('a', '', 'p_ingreso-2024', { nombre: 'a.json' }),
    copia('v1', '2026-01-01T10:00:00Z', 'p_ingreso-2024'),
    copia('v2', '2026-02-01T10:00:00Z', 'p_ingreso-2024'),
  ]);
  assert.deepEqual(o.map(x => x.id), ['v2', 'v1', 'a', 'z']);
  assert.equal(o[2]!.fecha, 'fecha desconocida');
  assert.ok(!o.some(x => x.fecha.includes('Invalid')));
});

test('cargar desde Drive: una copia sin tamaño se puede elegir', () => {
  const c = copia('s', '2026-05-02T10:00:00Z', 'p_ingreso-2024');
  assert.equal(c.tamano, undefined);
  assert.equal(opcionesParaCargar([c])[0]!.cargable, true);
});

test('cargar desde Drive: el registro que guarda la bienvenida deja «Guardar en Drive» en actualizar', () => {
  const c = copia('abc', '2026-05-02T10:00:00.123Z', 'p_ingreso-2024');
  const registro = { id: c.id, modificado: c.modificado };
  assert.equal(compararCopia(c, registro), 'misma');
  assert.deepEqual(decidirGuardado(c, registro), { accion: 'actualizar', id: 'abc' });
});

test('cargar desde Drive: una copia que no pasa la validación no se ofrece para importar', () => {
  const r = leerBackupTexto('{"no":"es un backup"}', plan);
  assert.equal(r.ok, false);
  assert.equal(leerBackupTexto('no es json', plan).ok, false);
});

test('mensajeErrorDrive: el nombre del botón es opcional y por defecto es «Conectar Google Drive»', () => {
  assert.equal(mensajeErrorDrive('token-vencido').mensaje, 'Se venció el acceso a Drive (dura cerca de una hora). Tocá «Conectar Google Drive» de nuevo.');
  assert.equal(mensajeErrorDrive('token-vencido', 'Cargar desde Drive').mensaje, 'Se venció el acceso a Drive (dura cerca de una hora). Tocá «Cargar desde Drive» de nuevo.');
  for (const t of ['popup-bloqueado', 'permiso-no-dado', 'sin-permiso', 'google-no-responde'] as const) {
    const m = mensajeErrorDrive(t, 'Cargar desde Drive').mensaje;
    assert.ok(m.includes('«Cargar desde Drive»') && !m.includes('Conectar Google Drive'), t);
  }
  assert.ok(!mensajeErrorDrive('no-encontrado', 'Cargar desde Drive', false).mensaje.includes('Guardar en Drive'));
  assert.match(mensajeErrorDrive('no-encontrado').mensaje, /Guardar en Drive/);
});
