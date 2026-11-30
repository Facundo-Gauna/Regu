import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarCoherencia } from '../src/vista/coherencia.ts';
import { datosEjemplo } from '../src/datos/ejemplo.ts';
import { aprobada, calendario, cursada, plan, regular, usuario } from './ayuda.ts';

const AM1 = 'analisis-matematico-1';
const AM2 = 'analisis-matematico-2';
const ALGEBRA = 'algebra-geometria-analitica';

test('coherencia: los datos de ejemplo no tienen avisos', () => {
  const d = datosEjemplo();
  for (const m of d.materias) assert.deepEqual(validarCoherencia(plan, calendario, d, m.materiaId), [], m.materiaId);
});

test('coherencia: promocionar Análisis 2 en 2023 y Análisis 1 en 2025 no tiene sentido', () => {
  const d = usuario([aprobada(AM1, '2025-07-03', 8, 'directa'), aprobada(ALGEBRA, '2022-12-10'), aprobada(AM2, '2023-07-03', 8, 'directa')]);
  const avisos = validarCoherencia(plan, calendario, d, AM2);
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0]!.materiaId, AM2);
  assert.equal(avisos[0]!.texto, 'Para cursarla en el 1.er cuatrimestre 2023, Análisis Matemático I todavía no estaba regular.');
  // Desde la otra punta (cambiar Análisis 1) también se ve: Análisis 2 depende de ella
  assert.deepEqual(validarCoherencia(plan, calendario, d, AM1).map(a => a.materiaId), [AM2]);
});

test('coherencia: para cursar alcanza con la correlativa regular, no hace falta aprobada', () => {
  const d = usuario([regular(AM1, 2024, '1C'), regular(ALGEBRA, 2024, '1C'), regular(AM2, 2025, '1C')]);
  assert.deepEqual(validarCoherencia(plan, calendario, d, AM2), []);
});

test('coherencia: cursando sin las correlativas avisa qué falta', () => {
  const d = usuario([regular(AM1, 2025, '1C'), { materiaId: AM2, cursadas: [cursada(2026, '1C', 'cursando')], finales: [] }]);
  assert.deepEqual(validarCoherencia(plan, calendario, d, AM2).map(a => a.texto), [
    'Para cursarla en el 1.er cuatrimestre 2026, Álgebra y Geometría Analítica todavía no estaba regular.',
  ]);
});

test('coherencia: aprobar el final antes que sus correlativas avisa, pasada la excepción del ciclo siguiente', () => {
  const d = usuario([
    { ...regular(AM1, 2022, '1C'), finales: [{ fecha: '2025-07-20', resultado: 'aprobado', nota: 6 }] },
    aprobada(ALGEBRA, '2022-12-10'),
    { ...regular(AM2, 2023, '1C'), aprobacion: { forma: 'final', nota: 7, fecha: '2025-06-10' } },
  ]);
  assert.deepEqual(validarCoherencia(plan, calendario, d, AM2).map(a => a.texto), [
    'Para aprobarla el 10/06/2025, Análisis Matemático I todavía no estaba aprobada.',
  ]);
});

test('coherencia: una corrección a mano o una equivalencia no se controlan', () => {
  const d = usuario([
    { materiaId: AM2, cursadas: [], finales: [], aprobacion: { forma: 'equivalencia', nota: null, fecha: '2023-03-01' } },
  ]);
  assert.deepEqual(validarCoherencia(plan, calendario, d, AM2), []);
  const c = usuario([{ materiaId: AM2, cursadas: [cursada(2023, '1C', 'regular')], finales: [], correccion: { estado: 'regular', motivo: 'x', fecha: '2023-07-01' } }]);
  assert.deepEqual(validarCoherencia(plan, calendario, c, AM2), []);
});
