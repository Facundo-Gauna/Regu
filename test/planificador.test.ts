import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluar } from '../src/motor/index.ts';
import { planificar, proximoInicio } from '../src/vista/planificador.ts';
import { calendario, cursada, plan, regular, usuario } from './ayuda.ts';
import type { DatosMateriaUsuario } from '../src/motor/tipos.ts';

const cursando = (materiaId: string): DatosMateriaUsuario => ({ materiaId, cursadas: [cursada(2026, '1C', 'cursando')], finales: [] });
const ids = (xs: { id: string }[]) => xs.map(x => x.id).sort();

test('la fecha por defecto es el inicio del próximo cuatrimestre', () => {
  assert.deepEqual(proximoInicio(calendario, '2026-05-01'), { fecha: '2026-08-10', estimada: false });
  const r = planificar(plan, calendario, usuario([]), [], '2026-05-01');
  assert.equal(r.fecha, '2026-08-10');
});

test('aprobar una correlativa habilita la siguiente', () => {
  // Economía pide AM I y AGA aprobadas para cursar
  const datos = usuario([regular('analisis-matematico-1', 2026, '1C'), regular('algebra-geometria-analitica', 2026, '1C')]);
  const sinPlan = planificar(plan, calendario, datos, [], '2026-07-10');
  assert.ok(!sinPlan.habilitaCursar.some(x => x.id === 'economia'));

  const r = planificar(plan, calendario, datos, [
    { materiaId: 'analisis-matematico-1', resultado: 'final-aprobado' },
    { materiaId: 'algebra-geometria-analitica', resultado: 'final-aprobado' },
  ], '2026-07-10');
  const eco = r.habilitaCursar.find(x => x.id === 'economia');
  assert.ok(eco, 'Economía se habilita');
  assert.deepEqual([...eco.gracias].sort(), ['algebra-geometria-analitica', 'analisis-matematico-1']);
  // Las materias del planteo no aparecen como habilitadas ni perdidas
  assert.ok(!r.habilitaCursar.some(x => x.id === 'analisis-matematico-1'));
  assert.deepEqual(r.pierdeCursar, []);
  // Avance hacia el título intermedio: +2 materias
  const inter = r.titulos.find(t => t.tipo === 'intermedio')!;
  assert.equal(inter.despues.aprobadas - inter.antes.aprobadas, 2);
});

test('con una sola correlativa aprobada no se habilita (pide las dos)', () => {
  const datos = usuario([regular('analisis-matematico-1', 2026, '1C'), regular('algebra-geometria-analitica', 2026, '1C')]);
  const r = planificar(plan, calendario, datos, [{ materiaId: 'analisis-matematico-1', resultado: 'final-aprobado' }], '2026-07-10');
  assert.ok(!r.habilitaCursar.some(x => x.id === 'economia'));
});

test('regularizar alcanza donde piden regular, no donde piden aprobada', () => {
  const datos = usuario([cursando('analisis-matematico-1'), cursando('algebra-geometria-analitica')]);
  const r = planificar(plan, calendario, datos, [
    { materiaId: 'analisis-matematico-1', resultado: 'cursada-regular' },
    { materiaId: 'algebra-geometria-analitica', resultado: 'cursada-regular' },
  ], '2026-05-01');
  assert.ok(r.habilitaCursar.some(x => x.id === 'analisis-matematico-2'), 'AM II pide AM I y AGA regulares');
  assert.ok(!r.habilitaCursar.some(x => x.id === 'economia'), 'Economía pide aprobadas');
  const inter = r.titulos.find(t => t.tipo === 'intermedio')!;
  assert.equal(inter.despues.aprobadas, inter.antes.aprobadas);
});

test('promocionar también cuenta como aprobada', () => {
  const datos = usuario([cursando('analisis-matematico-1'), cursando('algebra-geometria-analitica')]);
  const r = planificar(plan, calendario, datos, [
    { materiaId: 'analisis-matematico-1', resultado: 'promocion' },
    { materiaId: 'algebra-geometria-analitica', resultado: 'promocion' },
  ], '2026-05-01');
  assert.ok(r.habilitaCursar.some(x => x.id === 'economia'));
});

test('lo hipotético no se guarda ni muta la entrada', () => {
  const datos = usuario([cursando('analisis-matematico-1'), cursando('algebra-geometria-analitica')]);
  const antes = structuredClone(datos);
  const hipotesis = [{ materiaId: 'analisis-matematico-1', resultado: 'promocion' as const }];
  const copiaHipotesis = structuredClone(hipotesis);
  planificar(plan, calendario, datos, hipotesis, '2026-05-01');
  assert.deepEqual(datos, antes);
  assert.deepEqual(hipotesis, copiaHipotesis);
  // Con los datos reales, AM I sigue en curso
  const am1 = evaluar(plan, calendario, datos, '2026-08-10').materias.find(m => m.id === 'analisis-matematico-1')!;
  assert.equal(am1.estado.estado, 'cursando');
});

test('sin cambios, el diff queda vacío', () => {
  const datos = usuario([cursando('analisis-matematico-1'), regular('algebra-geometria-analitica', 2025, '2C')]);
  const r = planificar(plan, calendario, datos, [], '2026-05-01');
  assert.deepEqual(r.habilitaCursar, []);
  assert.deepEqual(r.habilitaRendir, []);
  assert.deepEqual(r.pierdeCursar, []);
  assert.deepEqual(r.pierdeRendir, []);
  assert.ok(r.titulos.every(t => t.antes.aprobadas === t.despues.aprobadas && t.antes.completo === t.despues.completo));
  assert.equal(r.hayCambios, false);
  assert.deepEqual(ids(r.titulos), ids(plan.titulos));
});
