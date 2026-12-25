// S13: en las materias básicas, sin nada propio ni de la cátedra, las notas de referencia son 7 y 6, sin confirmar.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Cursada, Evaluacion, ReglaCursada } from '../src/motor/tipos.ts';
import * as E from '../src/vista/editor-notas.ts';
import { notasQueMuestra } from '../src/vista/feedback-contexto.ts';
import { estadoEnCurso } from '../src/vista/inicio.ts';
import { notasNecesarias, resumenCursada } from '../src/vista/resumen-cursada.ts';
import { seguimientoCursada } from '../src/vista/seguimiento.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const reglas: ReglaCursada[] = JSON.parse(readFileSync(join(raiz, 'datos/reglas/utn-frvm-isi-2026.json'), 'utf8')).reglas;
const regla = (id: string) => reglas.find(r => r.materiaId === id)!;

const AM = ['Análisis Matemático I', 'Análisis Matemático II'];
const FISICAS = ['Física I', 'Física II'];
const AGA = 'Álgebra y Geometría Analítica';
const BASICAS_POR_PLAN: Record<string, string[]> = {
  'utn-frvm-civil-2023': [...AM, ...FISICAS, AGA, 'Química General'],
  'utn-frvm-electronica-2023': [...AM, ...FISICAS, AGA, 'Química General'],
  'utn-frvm-industrial-2023': [...AM, ...FISICAS, 'Álgebra General y Geometría Analítica', 'Química General'],
  'utn-frvm-isi-2008': [...AM, ...FISICAS, AGA, 'Química'],
  'utn-frvm-isi-2023': [...AM, ...FISICAS, AGA],
  'utn-frvm-mecanica-2023': [...AM, ...FISICAS, AGA, 'Química General'],
  'utn-frvm-quimica-2023': [...AM, ...FISICAS, AGA, 'Química'],
};

const ev = (id: string, nota: number | null, mas: Partial<Evaluacion> = {}): Evaluacion => ({ id, nombre: id, tipo: 'parcial', nota, ...mas });
const cursada = (mas: Partial<Cursada> = {}): Cursada => ({ id: 'c', ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando', evaluaciones: [ev('p1', 7), ev('p2', null)], ...mas });
const refs = (c: Partial<Cursada>, id: string, r?: ReglaCursada) => {
  const s = seguimientoCursada(c, r, id);
  return [s.umbrales.promocion, s.umbrales.regular, s.origenUmbrales];
};

test('en los 7 planes, por nombre: 7 y 6 exactamente en las básicas y 8 y 6 en todo lo demás', () => {
  const archivos = readdirSync(join(raiz, 'datos/planes')).filter(f => f.endsWith('.json'));
  assert.deepEqual(archivos.map(f => f.replace('.json', '')).sort(), Object.keys(BASICAS_POR_PLAN).sort());
  for (const archivo of archivos) {
    const plan = JSON.parse(readFileSync(join(raiz, 'datos/planes', archivo), 'utf8'));
    const cubiertas: string[] = [];
    for (const m of [...plan.materias, ...plan.electivas] as { id: string; nombre: string }[]) {
      const r = refs({}, m.id);
      if (r[2] === 'basicas') cubiertas.push(m.nombre);
      assert.deepEqual(r, r[2] === 'basicas' ? [7, 6, 'basicas'] : [8, 6, 'general'], `${archivo}: ${m.nombre}`);
    }
    assert.deepEqual(cubiertas.sort(), [...BASICAS_POR_PLAN[archivo.replace('.json', '')]!].sort(), archivo);
  }
});

test('lo propio, la plantilla y la regla de la cátedra siguen mandando en una básica', () => {
  assert.deepEqual(refs({ umbrales: { promocion: 9, regular: 4 } }, 'fisica-2', regla('fisica-2')), [9, 4, 'usuario']);
  assert.deepEqual(refs({ estructura: { partes: [], referencias: { promocion: 8, regular: 5 } } }, 'fisica-1'), [8, 5, 'plantilla']);
  assert.deepEqual(refs({}, 'fisica-2', regla('fisica-2')), [8, 6, 'planificacion']);
});

test('el valor por defecto de básicas no inventa cómo se aprueba', () => {
  assert.equal(seguimientoCursada(cursada(), undefined, 'fisica-1').criterio, null);
  assert.equal(resumenCursada(cursada(), undefined, 'fisica-1').veredicto, null);
});

test('con partes y sin criterio propio, el veredicto y la nota que falta usan 7', () => {
  const c = cursada({ estructura: { partes: [{ id: 'a', nombre: 'A', peso: 1 }], sinMinimo: true }, evaluaciones: [ev('p1', 7, { parte: 'a' }), ev('p2', null, { parte: 'a' })] });
  assert.deepEqual(notasNecesarias(c, undefined, 'fisica-1').get('p2'), { promocion: 7, regular: 5 });
  assert.deepEqual(notasNecesarias(c, undefined, 'legislacion').get('p2'), { promocion: 9, regular: 5 });
});

test('editor: muestra 7 y 6 en una básica, y guardar sin tocar no los vuelve propios', () => {
  const c = cursada();
  const b = E.borradorDe(c);
  const campos = E.camposCriterio(b, c, undefined, 'fisica-1');
  assert.deepEqual([campos.promocion.cada, campos.promocion.promedio, campos.regular.cada], ['7', '7', '6']);
  const res = E.armar(E.conCriterio(b, campos), c, undefined, () => 'x', 'fisica-1');
  assert.ok(res.ok);
  assert.equal(res.guardado.criterio, undefined);
  assert.equal(res.previa.criterio, undefined);
  assert.equal(res.previa.umbrales, undefined);
});

test('Inicio y los avisos de datos dicen lo mismo que la materia', () => {
  const c = cursada({ evaluaciones: [ev('p1', 7)] });
  assert.equal(estadoEnCurso({ id: 'fisica-1', cursada: c, porCerrar: null }).etiqueta, 'Nota de promoción');
  assert.equal(estadoEnCurso({ id: 'legislacion', cursada: c, porCerrar: null }).etiqueta, 'Nota de regular');
  assert.equal(estadoEnCurso({ id: 'fisica-2', cursada: c, porCerrar: null }, regla('fisica-2')).etiqueta, 'Nota de regular');
  assert.equal(notasQueMuestra(c, undefined, 'fisica-1'), 'Promocionar 7 · Regularizar 6 (lo común en las básicas)');
  assert.equal(notasQueMuestra(c, undefined, 'legislacion'), 'Promocionar 8 · Regularizar 6 (regla general)');
});
