import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validarPlan, validarReglas } from '../src/datos/validar.ts';
import { plan as planIsi } from './ayuda.ts';
import type { Plan } from '../src/motor/tipos.ts';

const leer = (ruta: string): unknown => JSON.parse(readFileSync(new URL(ruta, import.meta.url), 'utf8'));
const plan = leer('../datos/planes/utn-frvm-electronica-2023.json') as Plan;
const reglas = leer('../datos/reglas/utn-frvm-electronica-2026.json') as { planId: string; reglas: { materiaId: string; verificar: string[] }[] };

const materia = (id: string) => {
  const m = plan.materias.find(x => x.id === id);
  assert.ok(m, `falta la materia ${id}`);
  return m;
};
const electiva = (id: string) => {
  const e = plan.electivas.find(x => x.id === id);
  assert.ok(e, `falta la electiva ${id}`);
  return e;
};

test('S3 el plan de Electrónica 2023 es válido: 0 errores y un único aviso (el 43 repetido)', () => {
  const v = validarPlan(plan);
  assert.deepEqual(v.errores, []);
  assert.equal(v.avisos.filter(a => a.includes('número 43 repetido')).length, 1, v.avisos.join('\n'));
  assert.equal(v.avisos.filter(a => a.includes('repetido')).length, 1);
});

test('S3 datos generales: id, carrera, año, 6 niveles y cantidades', () => {
  assert.equal(plan.id, 'utn-frvm-electronica-2023');
  assert.equal(plan.carrera.id, 'electronica');
  assert.equal(plan.carrera.nombre, 'Ingeniería Electrónica');
  assert.deepEqual(plan.institucion, planIsi.institucion);
  assert.equal(plan.anioPlan, 2023);
  assert.equal(plan.niveles, 6);
  assert.equal(plan.materias.length, 37);
  assert.equal(plan.electivas.length, 8 + 1);
  assert.equal(plan.requisitos.length, 1);
  assert.equal(Math.max(...plan.materias.map(m => m.nivel)), 6);
});

test('S3 las reglas de Electrónica son válidas contra su plan', () => {
  assert.equal(reglas.planId, plan.id);
  assert.deepEqual(validarReglas(reglas, plan).errores, []);
});

test('S3 nivel 1: Análisis Matemático II (nº 5) cursa con 2-3 regulares y rinde con 2-3', () => {
  const m = materia('analisis-matematico-2');
  assert.equal(m.numero, 5);
  assert.equal(m.nivel, 1);
  assert.equal(m.regimen, '2C');
  assert.deepEqual(m.correlativas, {
    cursar: { regularizadas: ['algebra-geometria-analitica', 'analisis-matematico-1'], aprobadas: [] },
    rendir: { aprobadas: ['algebra-geometria-analitica', 'analisis-matematico-1'] },
  });
  assert.equal(materia('informatica-1').regimen, 'anual');
  assert.equal(materia('ingenieria-sociedad').regimen, '1C');
});

test('S3 nivel 2: Análisis de Señales y Sistemas (nº 9): cursada 5, aprobadas 2-3, rinde 5', () => {
  const m = materia('analisis-senales-sistemas');
  assert.equal(m.numero, 9);
  assert.equal(m.nivel, 2);
  assert.equal(m.regimen, 'anual');
  assert.deepEqual(m.correlativas, {
    cursar: { regularizadas: ['analisis-matematico-2'], aprobadas: ['algebra-geometria-analitica', 'analisis-matematico-1'] },
    rendir: { aprobadas: ['analisis-matematico-2'] },
  });
});

test('S3 nivel 3: Legislación (nº 18): cursada 8, aprobada 4, rinde 8', () => {
  const m = materia('legislacion');
  assert.equal(m.numero, 18);
  assert.equal(m.nivel, 3);
  assert.equal(m.regimen, '1C');
  assert.deepEqual(m.correlativas, {
    cursar: { regularizadas: ['informatica-2'], aprobadas: ['ingenieria-sociedad'] },
    rendir: { aprobadas: ['informatica-2'] },
  });
  assert.deepEqual(materia('ingles-2').correlativas.cursar.aprobadas, ['ingles-1']);
});

test('S3 nivel 4: Electrónica Aplicada II (nº 27): cursada 9-13-15-17-19, aprobadas 5-11-14', () => {
  const m = materia('electronica-aplicada-2');
  assert.equal(m.numero, 27);
  assert.equal(m.nivel, 4);
  assert.equal(m.regimen, 'anual');
  const cursadas = ['analisis-senales-sistemas', 'fisica-electronica', 'teoria-circuitos-1', 'dispositivos-electronicos', 'electronica-aplicada-1'];
  assert.deepEqual(m.correlativas, {
    cursar: { regularizadas: cursadas, aprobadas: ['analisis-matematico-2', 'fisica-2', 'ingles-1'] },
    rendir: { aprobadas: cursadas },
  });
  assert.deepEqual(materia('seguridad-higiene-medio-ambiente').correlativas, {
    cursar: { regularizadas: [], aprobadas: ['ingenieria-sociedad', 'quimica-general'] },
    rendir: { aprobadas: [] },
  });
});

test('S3 nivel 5: Medidas Electrónicas II (nº 30): cursada 22-23-26-27, aprobadas 7-13-15-16-19-21', () => {
  const m = materia('medidas-electronicas-2');
  assert.equal(m.numero, 30);
  assert.equal(m.nivel, 5);
  const cursadas = ['tecnicas-digitales-2', 'medidas-electronicas-1', 'sistemas-comunicaciones', 'electronica-aplicada-2'];
  assert.deepEqual(m.correlativas, {
    cursar: {
      regularizadas: cursadas,
      aprobadas: ['diseno-asistido-computadora', 'fisica-electronica', 'teoria-circuitos-1', 'tecnicas-digitales-1', 'electronica-aplicada-1', 'ingles-2'],
    },
    rendir: { aprobadas: cursadas },
  });
});

test('S3 nivel 6: Proyecto Final (nº 37): cursada 29-30-32, aprobadas 22-23-25-27, rinde TODAS', () => {
  const m = materia('proyecto-final');
  assert.equal(m.numero, 37);
  assert.equal(m.nivel, 6);
  assert.equal(m.regimen, '1C');
  assert.deepEqual(m.correlativas, {
    cursar: {
      regularizadas: ['tecnicas-digitales-3', 'medidas-electronicas-2', 'electronica-aplicada-3'],
      aprobadas: ['tecnicas-digitales-2', 'medidas-electronicas-1', 'maquinas-instalaciones-electricas', 'electronica-aplicada-2'],
    },
    rendir: { aprobadas: 'todas' },
  });
});

test('S3 electiva 41 (Lenguaje de Desc. y Simulación de Hardware): cursada 22-27, aprobada 16, rinde 22-27', () => {
  const e = electiva('lenguaje-descripcion-simulacion-hardware');
  assert.equal(e.numero, 41);
  assert.equal(e.regimen, '1C');
  assert.deepEqual(e.correlativas, {
    cursar: { regularizadas: ['tecnicas-digitales-2', 'electronica-aplicada-2'], aprobadas: ['tecnicas-digitales-1'] },
    rendir: { aprobadas: ['tecnicas-digitales-2', 'electronica-aplicada-2'] },
  });
});

test('S3 electiva 38 (Control de Procesos): cursada 23-31, sin aprobadas, rinde 23-31', () => {
  const e = electiva('control-procesos');
  assert.equal(e.numero, 38);
  assert.deepEqual(e.correlativas, {
    cursar: { regularizadas: ['medidas-electronicas-1', 'sistemas-control'], aprobadas: [] },
    rendir: { aprobadas: ['medidas-electronicas-1', 'sistemas-control'] },
  });
});

test('S3 Introducción a la Electrónica es electiva sin número y sin correlativas', () => {
  const e = electiva('introduccion-electronica');
  assert.equal(e.numero, undefined);
  assert.equal(e.regimen, '2C');
  assert.deepEqual(e.correlativas, { cursar: { regularizadas: [], aprobadas: [] }, rendir: { aprobadas: [] } });
});

test('S3 el número 43 está en dos electivas y las dos llevan verificar', () => {
  const con43 = plan.electivas.filter(e => e.numero === 43);
  assert.deepEqual(con43.map(e => e.id).sort(), ['hardware-sistemas-embebidos', 'radio-comunicaciones-fijas-moviles']);
  for (const e of con43) assert.ok((e.verificar ?? []).length > 0, e.id);
  assert.deepEqual(electiva('hardware-sistemas-embebidos').correlativas, {
    cursar: { regularizadas: ['tecnicas-digitales-2', 'electronica-aplicada-2'], aprobadas: ['tecnicas-digitales-1'] },
    rendir: { aprobadas: ['tecnicas-digitales-2', 'electronica-aplicada-2'] },
  });
  assert.deepEqual(electiva('radio-comunicaciones-fijas-moviles').correlativas, {
    cursar: { regularizadas: ['tecnicas-digitales-2', 'sistemas-comunicaciones'], aprobadas: [] },
    rendir: { aprobadas: ['tecnicas-digitales-2', 'sistemas-comunicaciones'] },
  });
});

test('S3 la PPS pide 200 horas reloj', () => {
  const pps = plan.requisitos.find(r => r.tipo === 'pps');
  assert.ok(pps);
  assert.equal(pps.numero, 46);
  assert.equal(pps.nivel, 6);
  assert.equal(pps.horas, 200);
  assert.equal(pps.horasUnidad, 'reloj');
});

test('S3 hay un título final y ningún intermedio', () => {
  assert.deepEqual(plan.titulos.map(t => [t.tipo, t.hastaNivel]), [['final', null]]);
});

test('S3 las básicas compartidas con ISI usan los mismos ids', () => {
  const comunes = ['analisis-matematico-1', 'analisis-matematico-2', 'algebra-geometria-analitica', 'fisica-1', 'fisica-2', 'ingenieria-sociedad', 'probabilidad-estadistica', 'ingles-1', 'ingles-2', 'legislacion', 'economia'];
  for (const id of comunes) {
    const e = materia(id);
    const i = planIsi.materias.find(x => x.id === id);
    assert.ok(i, `ISI no tiene ${id}`);
    assert.equal(e.nombre, i.nombre, id);
  }
});

test('S3 las reglas de Electrónica son solo de básicas de ISI, con la duda de que vienen de ISI', () => {
  assert.ok(reglas.reglas.length > 0);
  const idsIsi = new Set(planIsi.materias.map(m => m.id));
  for (const r of reglas.reglas) {
    assert.ok(idsIsi.has(r.materiaId), `${r.materiaId} no es de ISI`);
    assert.ok(plan.materias.some(m => m.id === r.materiaId), `${r.materiaId} no está en Electrónica`);
    assert.ok(r.verificar.some(d => d.includes('planificación de ISI') && d.includes('Electrónica')), r.materiaId);
  }
});
