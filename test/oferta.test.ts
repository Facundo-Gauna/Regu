// Oferta de otras carreras (T4, S5 y S6): qué materias de ISI se dictan también en Electrónica, en qué cuatrimestre y con qué horario.
// Los nombres entre comillas son los del plan de Electrónica 2023 (imagen escaneada del plan); los horarios, los de la grilla del 2C 2026.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validar, validarOferta } from '../src/datos/validar.ts';
import { cargarOferta, type ArchivoOferta } from '../src/datos/oferta.ts';
import { plan } from './ayuda.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUTA = join(raiz, 'datos/oferta/utn-frvm-2026.json');
const leer = (): ArchivoOferta => JSON.parse(readFileSync(RUTA, 'utf8'));
const sinTildes = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Nombre de la materia en el plan de Electrónica 2023 y régimen que figura ahí.
const ELECTRONICA: Record<string, { nombre: string; cuatrimestre: '1C' | '2C' | 'anual' }> = {
  'algebra-geometria-analitica': { nombre: 'Álgebra y Geometría Analítica', cuatrimestre: '1C' },
  'analisis-matematico-1': { nombre: 'Análisis Matemático I', cuatrimestre: '1C' },
  'ingenieria-sociedad': { nombre: 'Ingeniería y Sociedad', cuatrimestre: '1C' },
  'analisis-matematico-2': { nombre: 'Análisis Matemático II', cuatrimestre: '2C' },
  'fisica-1': { nombre: 'Física I', cuatrimestre: '2C' },
  'fisica-2': { nombre: 'Física II', cuatrimestre: '1C' },
  'probabilidad-estadistica': { nombre: 'Probabilidad y Estadística', cuatrimestre: '1C' },
  'ingles-1': { nombre: 'Ingles I', cuatrimestre: 'anual' },
  'ingles-2': { nombre: 'Ingles II', cuatrimestre: 'anual' },
  'legislacion': { nombre: 'Legislación', cuatrimestre: '1C' },
  'economia': { nombre: 'Economía', cuatrimestre: '1C' },
};

test('la oferta 2026 es válida contra el plan ISI 2023 y el validador la reconoce', () => {
  const archivo = leer();
  assert.deepEqual(validarOferta(archivo, plan).errores, []);
  assert.equal(validar(archivo).tipo, 'oferta');
  assert.equal(archivo.planId, plan.id);
  assert.equal(archivo.ciclo, 2026);
  assert.deepEqual(archivo.carreras, [{ id: 'electronica', nombre: 'Ingeniería Electrónica', planAnio: 2023 }]);
});

test('cada oferta es una básica común: misma materia de ISI con el mismo nombre que en el plan de Electrónica', () => {
  const { ofertas } = leer();
  assert.deepEqual(ofertas.map(o => o.materiaId).sort(), Object.keys(ELECTRONICA).sort());
  for (const o of ofertas) {
    const esperado = ELECTRONICA[o.materiaId]!;
    const isi = plan.materias.find(m => m.id === o.materiaId);
    assert.ok(isi, `${o.materiaId} no está en el plan ISI`);
    assert.equal(o.nombreEnCarrera, esperado.nombre);
    assert.equal(sinTildes(isi.nombre), sinTildes(esperado.nombre), `«${esperado.nombre}» no coincide con «${isi.nombre}»`);
  }
});

test('el cuatrimestre de Electrónica sale de su plan 2023 (Física I y AM II en el 2C; Física II en el 1C; Inglés anual)', () => {
  const { ofertas } = leer();
  for (const o of ofertas) {
    assert.equal(o.carrera, 'electronica');
    assert.equal(o.cuatrimestre, ELECTRONICA[o.materiaId]!.cuatrimestre, o.materiaId);
    assert.equal(o.origen, 'plan', o.materiaId);
  }
  const por = (id: string) => ofertas.find(o => o.materiaId === id)!;
  assert.equal(por('fisica-1').cuatrimestre, '2C');
  assert.equal(por('analisis-matematico-2').cuatrimestre, '2C');
  assert.equal(por('fisica-2').cuatrimestre, '1C');
  assert.equal(por('probabilidad-estadistica').cuatrimestre, '1C');
  assert.equal(por('ingles-1').cuatrimestre, 'anual');
});

test('horarios: solo los de la grilla del 2C 2026 con día y hora seguros; el resto queda sin conocer', () => {
  const { ofertas } = leer();
  const horarios = Object.fromEntries(ofertas.map(o => [o.materiaId, o.horarios]));
  assert.deepEqual(horarios['analisis-matematico-2'], [
    { dia: 'mie', inicio: '14:00', fin: '17:20' },
    { dia: 'vie', inicio: '14:00', fin: '17:20' },
  ]);
  assert.deepEqual(horarios['fisica-1'], [
    { dia: 'mar', inicio: '18:15', fin: '21:35' },
    { dia: 'jue', inicio: '18:15', fin: '21:35' },
  ]);
  for (const o of ofertas) {
    if (o.materiaId === 'analisis-matematico-2' || o.materiaId === 'fisica-1') continue;
    assert.equal(o.horarios, null, `${o.materiaId} no debería tener horario`);
  }
  // Nunca hay horario de un 1C ni de una anual: la única grilla es la del 2C 2026.
  for (const o of ofertas) if (o.cuatrimestre !== '2C') assert.equal(o.horarios, null, o.materiaId);
});

test('todo es «a confirmar»: cada oferta trae al menos una duda y el archivo dice que no es oficial', () => {
  const archivo = leer();
  assert.match(archivo.nota, /no oficial/i);
  for (const o of archivo.ofertas) assert.ok(Array.isArray(o.verificar) && o.verificar.length > 0, o.materiaId);
  const avisos = validarOferta(archivo, plan).avisos;
  assert.ok(avisos.some(a => /fisica-1.*verificar/.test(a)), avisos.join('\n'));
});

function roto(cambiar: (a: ArchivoOferta) => void): string[] {
  const a = leer();
  cambiar(a);
  return validarOferta(a, plan).errores;
}

test('el validador rechaza cada error de una oferta, uno por vez', () => {
  const casos: [string, (a: ArchivoOferta) => void, RegExp][] = [
    ['materia fuera del plan', a => { a.ofertas[0]!.materiaId = 'no-existe'; }, /oferta no-existe\/electronica: la materia no está en el plan/],
    ['carrera no declarada', a => { a.ofertas[0]!.carrera = 'quimica'; }, /: la carrera 'quimica' no está declarada en 'carreras'/],
    ['cuatrimestre inválido', a => { a.ofertas[0]!.cuatrimestre = '3C' as never; }, /: cuatrimestre '3C' inválido \(1C, 2C o anual\)/],
    ['origen inválido', a => { a.ofertas[0]!.origen = 'rumor' as never; }, /: origen 'rumor' inválido \(plan o grilla\)/],
    ['inicio igual al fin', a => { a.ofertas.find(o => o.horarios)!.horarios![0]!.fin = '14:00'; }, /: horarios\[0\]: La hora de fin tiene que ser después de la de inicio/],
    ['inicio después del fin', a => { a.ofertas.find(o => o.horarios)!.horarios![0]!.inicio = '18:00'; }, /: horarios\[0\]: La hora de fin tiene que ser después de la de inicio/],
    ['día inválido', a => { a.ofertas.find(o => o.horarios)!.horarios![1]!.dia = 'dom' as never; }, /: horarios\[1\]: Elegí un día de lunes a sábado/],
    ['hora mal escrita', a => { a.ofertas.find(o => o.horarios)!.horarios![0]!.inicio = '25:00'; }, /: horarios\[0\]: Escribí la hora como 18:30/],
    ['horarios que no son lista ni null', a => { (a.ofertas[0] as { horarios: unknown }).horarios = 'mañana'; }, /: 'horarios' debe ser una lista o null/],
    ['oferta repetida', a => { a.ofertas.push(structuredClone(a.ofertas[0]!)); }, /: repetida para la misma materia y carrera/],
    ['verificar que no es lista', a => { (a.ofertas[0] as { verificar: unknown }).verificar = 'dudas'; }, /: 'verificar' debe ser una lista/],
    ['carrera repetida', a => { a.carreras.push(structuredClone(a.carreras[0]!)); }, /carrera 'electronica': id duplicado/],
    ['plan equivocado', a => { a.planId = 'utn-frvm-isi-2008'; }, /oferta: planId 'utn-frvm-isi-2008' no es el plan 'utn-frvm-isi-2023'/],
    ['ciclo inválido', a => { a.ciclo = 'este' as never; }, /oferta: ciclo inválido/],
  ];
  for (const [nombre, cambiar, esperado] of casos) {
    const errores = roto(cambiar);
    assert.equal(errores.length, 1, `${nombre}: ${errores.join(' | ')}`);
    assert.match(errores[0]!, esperado, nombre);
  }
  assert.deepEqual(validarOferta({ tipo: 'oferta' }).errores.slice(0, 2), ["oferta: falta el campo 'schemaVersion'", "oferta: falta el campo 'id'"]);
  assert.deepEqual(validarOferta([]).errores, ['oferta: el archivo no es un objeto']);
});

test('cargarOferta: devuelve la oferta si es válida y los errores si no (la app no la usa rota)', () => {
  const ok = cargarOferta(leer(), plan);
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.oferta.ofertas.length, Object.keys(ELECTRONICA).length);
  const mal = leer();
  mal.ofertas[0]!.materiaId = 'no-existe';
  const r = cargarOferta(mal, plan);
  assert.equal(r.ok, false);
  if (!r.ok) assert.deepEqual(r.errores, ['Oferta: oferta no-existe/electronica: la materia no está en el plan']);
  const sinPlan = cargarOferta(leer(), null);
  assert.deepEqual(sinPlan, { ok: false, errores: ['Oferta: no hay plan válido para comprobarla'] });
});

test('validar-datos revisa datos/oferta contra el plan y falla con una oferta rota', () => {
  const salida = execFileSync(process.execPath, [join(raiz, 'herramientas/validar-datos.mjs')], { encoding: 'utf8' });
  assert.match(salida, /✓ datos\/oferta\/utn-frvm-2026\.json: 0 errores/);
  const dir = mkdtempSync(join(tmpdir(), 'regu-oferta-'));
  try {
    const mal = leer();
    mal.ofertas[0]!.materiaId = 'no-existe';
    const archivo = join(dir, 'oferta.json');
    writeFileSync(archivo, JSON.stringify(mal));
    let codigo = 0;
    let out = '';
    try {
      execFileSync(process.execPath, [join(raiz, 'herramientas/validar-datos.mjs'), archivo], { encoding: 'utf8' });
    } catch (e) {
      const err = e as { status: number; stdout: string };
      codigo = err.status;
      out = err.stdout;
    }
    assert.equal(codigo, 1);
    assert.match(out, /ERROR {2}oferta no-existe\/electronica: la materia no está en el plan/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
