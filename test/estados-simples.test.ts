// Cuatro estados para cargar una materia (cursando, regular, libre, aprobada) y los errores que reportaron usuarios.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluar, ConsultaCalendario } from '../src/motor/index.ts';
import * as A from '../src/datos/acciones.ts';
import { cursadasPorCerrar } from '../src/vista/cierres.ts';
import { detalleCorto, presentarMateria } from '../src/vista/estados.ts';
import { calendario, plan, usuario } from './ayuda.ts';

const cal = new ConsultaCalendario(calendario);
const ID = 'analisis-matematico-1';
const resumen = (d: ReturnType<typeof usuario>, hoy: string, id = ID) => evaluar(plan, calendario, d, hoy).materias.find(m => m.id === id)!;

test('error: empezar a cursar y después marcarla aprobada desde el mapa no vuelve a preguntar cómo te fue', () => {
  let d = A.agregarCursada(usuario([]), ID, { ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando' });
  assert.equal(cursadasPorCerrar(d, cal, '2026-08-01').length, 1);
  d = A.fijarEstado(d, ID, { estado: 'aprobada', forma: 'directa', nota: 8, fecha: '2026-07-03' });
  assert.deepEqual(cursadasPorCerrar(d, cal, '2026-08-01'), []);
  const e = resumen(d, '2026-08-01').estado;
  assert.deepEqual([e.estado, e.forma, e.nota], ['aprobada', 'directa', 8]);
  // La cursada queda cerrada como promoción y conserva sus datos
  assert.equal(d.materias[0]!.cursadas[0]!.resultado, 'aprobada-directa');
});

test('error: una aprobación vieja con otra forma no gana cuando la persona vuelve a marcarla aprobada', () => {
  let d = A.fijarAprobacion(usuario([]), ID, { forma: 'directa', nota: null, fecha: '2026-07-03', registradaEnMesa: false });
  d = A.fijarEstado(d, ID, { estado: 'aprobada', forma: 'final', nota: 9, fecha: '2026-07-20' });
  const e = resumen(d, '2026-08-01').estado;
  assert.deepEqual([e.estado, e.forma, e.nota, e.pendienteRegistrarMesa], ['aprobada', 'final', 9, false]);
  assert.equal(d.materias[0]!.aprobacion, undefined);
});

test('error: una promoción con nota muestra la nota aunque falte pasarla al acta', () => {
  const d = A.fijarEstado(usuario([]), ID, { estado: 'aprobada', forma: 'directa', nota: 8, fecha: '2026-07-03', faltaActa: true });
  const r = resumen(d, '2026-08-01');
  assert.equal(r.estado.pendienteRegistrarMesa, true);
  assert.equal(presentarMateria(r).etiqueta, 'Aprobada · 8');
  assert.match(detalleCorto(r, '2026-08-01'), /Promoción con 8/);
  assert.doesNotMatch(r.estado.razones.join(' '), /falta cargar la nota/);
});

test('cuatro estados: regular y libre cierran la cursada en curso, cursando la abre', () => {
  let d = A.fijarEstado(usuario([]), ID, { estado: 'cursando', ciclo: 2026, cuatrimestre: '1C' });
  assert.equal(resumen(d, '2026-05-01').estado.estado, 'cursando');
  d = A.guardarEvaluacion(d, ID, '2026-1C', { id: 'p1', nombre: 'Parcial 1', tipo: 'parcial', nota: 7 });
  const reg = A.fijarEstado(d, ID, { estado: 'regular', ciclo: 2026, cuatrimestre: '1C', fecha: '2026-05-02' });
  assert.equal(resumen(reg, '2026-05-02').estado.estado, 'regular');
  assert.equal(reg.materias[0]!.cursadas.length, 1);
  assert.equal(reg.materias[0]!.cursadas[0]!.evaluaciones?.length, 1, 'conserva las notas');
  const libre = A.fijarEstado(d, ID, { estado: 'libre', ciclo: 2026, cuatrimestre: '1C', fecha: '2026-05-02' });
  assert.equal(resumen(libre, '2026-05-02').estado.estado, 'recursar');
});

test('cuatro estados: pasar de aprobada a regular saca la aprobación y el final aprobado', () => {
  let d = A.fijarEstado(usuario([]), ID, { estado: 'aprobada', forma: 'final', nota: 7, fecha: '2026-07-20', ciclo: 2026, cuatrimestre: '1C', cierre: '2026-07-03' });
  assert.equal(resumen(d, '2026-08-01').estado.estado, 'aprobada');
  d = A.fijarEstado(d, ID, { estado: 'regular', ciclo: 2026, cuatrimestre: '1C', fecha: '2026-07-03' });
  assert.equal(resumen(d, '2026-08-01').estado.estado, 'regular');
  assert.equal(d.materias[0]!.finales.length, 0);
});

test('fin de cursada: «todavía no sé» deja la cursada en espera y no la vuelve a preguntar arriba de todo', () => {
  let d = A.agregarCursada(usuario([]), ID, { ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando' });
  d = A.marcarEnEspera(d, ID, '2026-1C', '2026-07-10');
  const pc = cursadasPorCerrar(d, cal, '2026-08-01');
  assert.equal(pc.length, 1);
  assert.equal(pc[0]!.enEspera, true);
  assert.equal(resumen(d, '2026-08-01').estado.estado, 'cursando');
  // Al contar el resultado, la espera se va con la cursada cerrada
  d = A.declararResultado(d, ID, { resultado: 'regular', fecha: '2026-07-03' });
  assert.equal(d.materias[0]!.cursadas[0]!.enEspera, undefined);
  assert.deepEqual(cursadasPorCerrar(d, cal, '2026-08-01'), []);
});

test('fechas deducidas: el cierre sale del calendario, la anual cierra con el 2.º cuatrimestre y otro año se estima', async () => {
  const { armarEstado, cierreDe } = await import('../src/vista/eleccion.ts');
  assert.deepEqual(cierreDe(cal, 2026, '1C', '2026-12-01'), { fecha: '2026-07-03', estimada: false });
  assert.deepEqual(cierreDe(cal, 2026, 'anual', '2026-12-01'), { fecha: '2026-11-27', estimada: false });
  // Declarado antes de que termine: hoy, para que se vea enseguida
  assert.deepEqual(cierreDe(cal, 2026, '2C', '2026-10-15'), { fecha: '2026-10-15', estimada: false });
  // Un año que el calendario no trae
  assert.deepEqual(cierreDe(cal, 2024, '1C', '2026-12-01'), { fecha: '2024-07-03', estimada: true });

  const hoy = '2026-12-01';
  const r = armarEstado(cal, hoy, { opcion: 'regular', ciclo: 2025, cuatrimestre: 'anual' });
  assert.ok('estado' in r);
  assert.deepEqual(r.estado, { estado: 'regular', ciclo: 2025, cuatrimestre: 'anual', fecha: '2025-11-27' });
  assert.deepEqual(armarEstado(cal, hoy, { opcion: 'regular', ciclo: null, cuatrimestre: '1C' }), { error: 'Indicá el año en que la cursaste (por ejemplo, 2026)' });
  // Con una cursada en curso no hace falta el año
  assert.ok('estado' in armarEstado(cal, hoy, { opcion: 'libre', ciclo: null, cuatrimestre: '1C', hayAbierta: true }));
  // Aprobada por final: nota y fecha obligatorias, el año no
  assert.deepEqual(armarEstado(cal, hoy, { opcion: 'aprobada', forma: 'final', ciclo: null, cuatrimestre: '1C', fecha: '2026-07-20' }), { error: 'Indicá la nota del final' });
  assert.deepEqual(armarEstado(cal, hoy, { opcion: 'aprobada', forma: 'final', ciclo: null, cuatrimestre: '1C', fecha: '2026-07-20', nota: '11' }), { error: 'La nota de una materia aprobada va de 6 a 10' });
  const f = armarEstado(cal, hoy, { opcion: 'aprobada', forma: 'final', ciclo: null, cuatrimestre: '1C', fecha: '2026-07-20', nota: '9' });
  assert.deepEqual(f, { estado: { estado: 'aprobada', forma: 'final', nota: 9, fecha: '2026-07-20' } });
  // Promoción: nota opcional, fecha deducida
  const p = armarEstado(cal, hoy, { opcion: 'aprobada', forma: 'directa', ciclo: 2026, cuatrimestre: '1C', nota: '' });
  assert.deepEqual(p, { estado: { estado: 'aprobada', forma: 'directa', nota: null, fecha: '2026-07-03', ciclo: 2026, cuatrimestre: '1C' } });
});

test('cuatro estados: regular con la práctica promocionada deja el final solo teórico', () => {
  const d = A.fijarEstado(usuario([]), 'fisica-2', { estado: 'regular', ciclo: 2026, cuatrimestre: '2C', fecha: '2026-11-27', practica: true });
  const e = resumen(d, '2026-12-01', 'fisica-2').estado;
  assert.deepEqual([e.estado, e.promocionPractica], ['regular', true]);
});
