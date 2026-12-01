// Reglas de cátedra de 2.º año: cada materia tiene su regla transcripta de la planificación 2026, válida y «a confirmar».
// Los juegos de notas salen del texto de cada planificación (planes/descargas/planificaciones/).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Evaluacion, ReglaCursada } from '../src/motor/tipos.ts';
import { validarReglas } from '../src/datos/validar.ts';
import { queFalta, seguimientoCursada } from '../src/vista/seguimiento.ts';
import { plan } from './ayuda.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const archivo = JSON.parse(readFileSync(join(raiz, 'datos/reglas/utn-frvm-isi-2026.json'), 'utf8'));
const reglas: ReglaCursada[] = archivo.reglas;
const regla = (id: string) => {
  const r = reglas.find(x => x.materiaId === id);
  assert.ok(r, `falta la regla de ${id}`);
  return r;
};

let n = 0;
const ev = (nombre: string, nota: number | null, extra: Partial<Evaluacion> = {}): Evaluacion => ({ id: `s${++n}`, nombre, tipo: 'parcial', nota, ...extra });
const notas = (...ns: number[]) => ns.map((x, i) => ev(`Instancia ${i + 1}`, x));
const falta = (id: string, evaluaciones: Evaluacion[]) => queFalta(seguimientoCursada({ evaluaciones }, regla(id)), regla(id));
/** Veredicto [promoción, regular] con estas notas; `undefined` si la regla no fija ese nivel. */
const veredicto = (id: string, evaluaciones: Evaluacion[]) => {
  const q = falta(id, evaluaciones);
  assert.equal(q.calculable, true, `${id} debería calcularse`);
  return [q.promocion?.estado, q.regular?.estado];
};

const SEGUNDO: Record<string, ReglaCursada['tipo']> = {
  'analisis-matematico-2': 'texto',
  'fisica-2': 'notas',
  'ingenieria-sociedad': 'notas',
  'ingles-2': 'notas',
  'sintaxis-semantica-lenguajes': 'notas',
  'paradigmas-programacion': 'puntos',
  'sistemas-operativos': 'notas',
  'analisis-sistemas-informacion': 'notas',
};

// ---------- El archivo ----------

test('2.º año: el archivo es válido contra el plan y trae una regla 2026 por cada materia del nivel 2', () => {
  assert.deepEqual(validarReglas(archivo, plan).errores, []);
  const segundo = plan.materias.filter(m => m.nivel === 2).map(m => m.id).sort();
  assert.deepEqual(Object.keys(SEGUNDO).sort(), segundo);
  for (const id of segundo) {
    const r = regla(id);
    assert.equal(r.ciclo, 2026, id);
    assert.equal(r.tipo, SEGUNDO[id], id);
  }
});

test('2.º año: cada regla carga sola y valida (fuente con archivo, sección y cita)', () => {
  for (const id of Object.keys(SEGUNDO)) {
    const r = regla(id);
    assert.deepEqual(validarReglas({ ...archivo, reglas: [r] }, plan).errores, [], id);
    assert.match(r.fuente.archivo, /\.pdf$/, id);
    assert.ok(r.fuente.seccion && r.fuente.cita && r.resumen && r.recuperatorios, id);
  }
});

test('2.º año: ninguna regla está confirmada; todas tienen dudas en verificar', () => {
  for (const id of Object.keys(SEGUNDO)) {
    const v = regla(id).verificar;
    assert.ok(v.length > 0 && v.every(d => typeof d === 'string' && d.trim().length > 0), `${id} sin dudas en verificar`);
  }
});

// ---------- Inglés II: «aprueben las tres instancias de evaluación con un 80% (lo que equivale a 8)» / «con el 60% (… 6)» ----------

test('Inglés II: tres instancias con 8 → directa; un 7 → solo regular; con dos cargadas queda pendiente', () => {
  assert.deepEqual(veredicto('ingles-2', notas(8, 9, 8)), ['cumple', 'cumple']);
  assert.deepEqual(veredicto('ingles-2', notas(8, 7, 9)), ['no-cumple', 'cumple']);
  assert.deepEqual(veredicto('ingles-2', notas(8, 9)), ['pendiente', 'pendiente']);
  assert.deepEqual(veredicto('ingles-2', notas(5, 9, 9)), ['no-cumple', 'no-cumple']);
});

// ---------- Sintaxis y Semántica: «6 (seis) o 7 (siete) en las tres instancias» / «8 (ocho), 9 (nueve) o 10 (diez) en las TRES» ----------

test('Sintaxis y Semántica: 8, 10 y 9 → directa; 7, 6 y 9 → regular; con una en 5 no regulariza', () => {
  const id = 'sintaxis-semantica-lenguajes';
  assert.deepEqual(veredicto(id, notas(8, 10, 9)), ['cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(7, 6, 9)), ['no-cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(9, 8)), ['pendiente', 'pendiente']);
  assert.deepEqual(veredicto(id, notas(5, 9, 9)), ['no-cumple', 'no-cumple']);
});

test('Sintaxis y Semántica: con 8 o más en el recuperatorio integrador también se accede a la directa', () => {
  const id = 'sintaxis-semantica-lenguajes';
  const [a, b, c] = notas(9, 5, 8);
  const rec = ev('Recuperatorio integrador', 8, { tipo: 'recuperatorio', reemplazaA: b!.id });
  assert.deepEqual(veredicto(id, [a!, b!, c!, rec]), ['cumple', 'cumple']);
});

// ---------- Sistemas Operativos: «con nota promedio 8 o superior» / «con nota promedio 6 o superior» ----------

test('Sistemas Operativos: promedio 8 → directa; promedio 7,33 → regular; con dos notas dice lo que falta', () => {
  const id = 'sistemas-operativos';
  assert.deepEqual(veredicto(id, notas(8, 8, 8)), ['cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(7, 7, 8)), ['no-cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(10, 10)), ['pendiente', 'pendiente']);
  assert.deepEqual(veredicto(id, notas(5, 5, 7)), ['no-cumple', 'no-cumple']);
});

// ---------- Análisis de Sistemas: «3 instancias … con valores de 6 o superior» / «valor absoluto de 8 o superior» ----------

test('Análisis de Sistemas: tres parciales con 8 → directa; un 7,9 no se redondea → solo regular; un 5,99 no regulariza', () => {
  const id = 'analisis-sistemas-informacion';
  assert.deepEqual(veredicto(id, notas(8, 8, 8)), ['cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(8, 7.9, 9)), ['no-cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(6, 5.99, 9)), ['no-cumple', 'no-cumple']);
  assert.deepEqual(veredicto(id, notas(9)), ['pendiente', 'pendiente']);
});

test('Análisis de Sistemas: «la nota obtenida pisa la nota del parcial anterior»; el TPI depende de vos', () => {
  const id = 'analisis-sistemas-informacion';
  const [a, b, c] = notas(9, 7, 8);
  const rec = ev('Recuperatorio 2.º parcial', 8, { tipo: 'recuperatorio', reemplazaA: b!.id });
  assert.deepEqual(veredicto(id, [a!, b!, c!, rec]), ['cumple', 'cumple']);
  assert.ok(falta(id, []).dependeDeVos.some(t => /Trabajo Práctico Integrador/.test(t)));
});

// ---------- Ingeniería y Sociedad: «Dos evaluaciones parciales con nota 8 (ocho) o superior. No promedio.» ----------

test('Ingeniería y Sociedad: dos parciales y el integrador (escrito y oral) con 8 → directa; un 7 no se promedia', () => {
  const id = 'ingenieria-sociedad';
  assert.deepEqual(veredicto(id, notas(8, 8, 8, 8)), ['cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(9, 9, 10, 7)), ['no-cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(8, 8)), ['pendiente', 'pendiente']);
  assert.deepEqual(veredicto(id, notas(6, 5, 8, 8)), ['no-cumple', 'no-cumple']);
});

// ---------- Física II: «promedio igual o superior a 8 … siempre y cuando no exista una calificación inferior a 6» ----------

test('Física II: promedio 8 sin notas menores a 6 → directa; 10, 10 y 5 no; 7, 8 y 8 → solo regular', () => {
  const id = 'fisica-2';
  assert.deepEqual(veredicto(id, notas(8, 8, 8)), ['cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(10, 10, 6)), ['cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(10, 10, 5)), ['no-cumple', 'no-cumple']);
  assert.deepEqual(veredicto(id, notas(7, 8, 8)), ['no-cumple', 'cumple']);
  assert.ok(falta(id, []).dependeDeVos.some(t => /75 %/.test(t)));
});

// ---------- Paradigmas de Programación: «Si el alumno logra el 80% o más de los puntos» ----------

test('Paradigmas: 80 de 100 puntos → directa; 79 no; con puntos en juego queda pendiente; no fija mínimo para regularizar', () => {
  const id = 'paradigmas-programacion';
  const act = (nombre: string, puntos: number, nota: number) => ev(nombre, nota, { peso: puntos, tipo: 'otra' });
  assert.equal(regla(id).puntosTotal, 100);
  assert.deepEqual(veredicto(id, [act('Parciales', 50, 10), act('TPI', 50, 6)]), ['cumple', undefined]);
  assert.deepEqual(veredicto(id, [act('Parciales', 50, 10), act('TPI', 50, 5.8)]), ['no-cumple', undefined]);
  assert.deepEqual(veredicto(id, [act('Parciales', 50, 9)]), ['pendiente', undefined]);
});

// ---------- Análisis Matemático II: no se calcula ----------

test('Análisis Matemático II queda como texto: el promedio de los RA no dice cómo pesan las actividades', () => {
  const id = 'analisis-matematico-2';
  assert.equal(falta(id, notas(9, 9, 9)).calculable, false);
  assert.ok(regla(id).verificar.some(v => /no se calcula/i.test(v)));
});
