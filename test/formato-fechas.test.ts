// Un solo formato de fecha por contexto: «12 dic» en listas y tarjetas (con el año solo si no es el actual),
// «lunes 12 de diciembre» en el título de Inicio y «12/12/2026» solo en formularios y backup.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fechaCorta, fechaLarga, fechaLista, rangoLista } from '../src/vista/formato.ts';
import { crearContexto } from '../src/motor/contexto.ts';
import { puedeRendir } from '../src/motor/disponibilidad.ts';
import type { DatosMateriaUsuario } from '../src/motor/tipos.ts';
import { calendario, plan, regular, usuario } from './ayuda.ts';

test('listas y tarjetas: «12 dic», sin cero adelante y con el año solo si no es el de hoy', () => {
  assert.equal(fechaLista('2026-12-12', '2026-11-23'), '12 dic');
  assert.equal(fechaLista('2026-03-05', '2026-11-23'), '5 mar');
  assert.equal(fechaLista('2027-01-08', '2026-11-23'), '8 ene 2027');
  assert.equal(fechaLista('2025-09-30', '2026-01-02'), '30 sep 2025');
  // Los doce meses, abreviados y en minúscula
  const meses = Array.from({ length: 12 }, (_, i) => fechaLista(`2026-${String(i + 1).padStart(2, '0')}-01`, '2026-06-15'));
  assert.deepEqual(meses, ['1 ene', '1 feb', '1 mar', '1 abr', '1 may', '1 jun', '1 jul', '1 ago', '1 sep', '1 oct', '1 nov', '1 dic']);
});

test('rangos en listas: el mes una sola vez si no cambia y el año al final solo si no es el actual', () => {
  assert.equal(rangoLista('2026-12-10', '2026-12-18', '2026-11-23'), '10 – 18 dic');
  assert.equal(rangoLista('2026-11-28', '2026-12-04', '2026-11-23'), '28 nov – 4 dic');
  assert.equal(rangoLista('2026-12-10', '2026-12-10', '2026-11-23'), '10 dic');
  assert.equal(rangoLista('2026-12-20', '2027-01-08', '2026-11-23'), '20 dic – 8 ene 2027');
  assert.equal(rangoLista('2027-02-08', '2027-02-26', '2026-11-23'), '8 – 26 feb 2027');
  assert.equal(rangoLista('2027-02-22', '2027-03-05', '2026-11-23'), '22 feb – 5 mar 2027');
});

test('el título de Inicio y los formularios no cambian de formato', () => {
  assert.equal(fechaLarga('2026-12-14'), 'lunes 14 de diciembre');
  assert.equal(fechaCorta('2026-12-12'), '12/12/2026');
});

const ctx = (materias: DatosMateriaUsuario[], fecha: string) => crearContexto(plan, calendario, usuario(materias), fecha);

test('motor: el final aprobado se muestra como en las listas, con el año si es de otro año', () => {
  const am1 = regular('analisis-matematico-1', 2026, '1C', [{ fecha: '2026-12-15', resultado: 'aprobado', nota: 8 }]);
  assert.deepEqual(ctx([am1], '2026-12-20').estados.get('analisis-matematico-1')!.razones, ['Final aprobado el 15 dic con 8']);
  assert.deepEqual(ctx([am1], '2027-04-01').estados.get('analisis-matematico-1')!.razones, ['Final aprobado el 15 dic 2026 con 8']);
});

test('motor: el plazo sin correlativas para rendir y su vencimiento, como en las listas', () => {
  const datos = [
    regular('bases-datos', 2026, '1C'),
    regular('sintaxis-semantica-lenguajes', 2025, '2C'),
    regular('analisis-sistemas-informacion', 2025, 'anual'),
  ];
  const dentro = puedeRendir(ctx(datos, '2026-12-10'), 'bases-datos');
  assert.equal(dentro.excepcion, 'No se exigen correlativas para rendir hasta el 12 mar 2028 (fecha estimada): es el ciclo lectivo siguiente al cursado (Ord. 1549 7.2.2)');
  const vencida = puedeRendir(ctx(datos, '2028-07-15'), 'bases-datos');
  assert.match(vencida.razones.at(-1)!, /\(la excepción del ciclo siguiente al cursado venció el 12 mar\)$/);
});
