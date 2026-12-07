// Reglas de cátedra de 3.er año: cada materia tiene su regla transcripta de la planificación 2026, válida y «a confirmar».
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
const ev = (nombre: string, nota: number | null, extra: Partial<Evaluacion> = {}): Evaluacion => ({ id: `t${++n}`, nombre, tipo: 'parcial', nota, ...extra });
const notas = (...ns: number[]) => ns.map((x, i) => ev(`Instancia ${i + 1}`, x));
const falta = (id: string, evaluaciones: Evaluacion[]) => queFalta(seguimientoCursada({ evaluaciones }, regla(id)), regla(id));
/** Veredicto [promoción, regular] con estas notas; `undefined` si la regla no fija ese nivel. */
const veredicto = (id: string, evaluaciones: Evaluacion[]) => {
  const q = falta(id, evaluaciones);
  assert.equal(q.calculable, true, `${id} debería calcularse`);
  return [q.promocion?.estado, q.regular?.estado];
};

const TERCERO: Record<string, ReglaCursada['tipo']> = {
  'probabilidad-estadistica': 'notas',
  'economia': 'notas',
  'bases-datos': 'notas',
  'desarrollo-software': 'notas',
  'comunicacion-datos': 'notas',
  'analisis-numerico': 'notas',
  'diseno-sistemas-informacion': 'notas',
};

// ---------- El archivo ----------

test('3.er año: el archivo es válido contra el plan y trae una regla 2026 por cada materia del nivel 3', () => {
  assert.deepEqual(validarReglas(archivo, plan).errores, []);
  const tercero = plan.materias.filter(m => m.nivel === 3).map(m => m.id).sort();
  assert.deepEqual(Object.keys(TERCERO).sort(), tercero);
  for (const id of tercero) {
    const r = regla(id);
    assert.equal(r.ciclo, 2026, id);
    assert.equal(r.tipo, TERCERO[id], id);
  }
});

test('3.er año: cada regla carga sola y valida (fuente con archivo, sección y cita)', () => {
  for (const id of Object.keys(TERCERO)) {
    const r = regla(id);
    assert.deepEqual(validarReglas({ ...archivo, reglas: [r] }, plan).errores, [], id);
    assert.match(r.fuente.archivo, /\.pdf$/, id);
    assert.ok(r.fuente.seccion && r.fuente.cita && r.resumen && r.recuperatorios, id);
  }
});

test('3.er año: ninguna regla está confirmada; todas tienen dudas en verificar', () => {
  for (const id of Object.keys(TERCERO)) {
    const v = regla(id).verificar;
    assert.ok(v.length > 0 && v.every(d => typeof d === 'string' && d.trim().length > 0), `${id} sin dudas en verificar`);
  }
});

// ---------- Probabilidad y Estadística: «promocionará en forma directa la instancia que logre una calificación igual o superior a 8 (ocho) tanto en la parte práctica como teórica» ----------

test('Probabilidad y Estadística: 2 parciales prácticos y 3 teóricas con 8 → directa; un 7 no; no fija número para regularizar', () => {
  const id = 'probabilidad-estadistica';
  assert.equal(regla(id).instancias, 5);
  assert.equal(regla(id).regular, undefined);
  assert.deepEqual(veredicto(id, notas(8, 8, 9, 10, 8)), ['cumple', undefined]);
  assert.deepEqual(veredicto(id, notas(8, 8, 9, 7, 10)), ['no-cumple', undefined]);
  assert.deepEqual(veredicto(id, notas(9, 9)), ['pendiente', undefined]);
  assert.ok(falta(id, []).dependeDeVos.some(t => /75 %/.test(t)));
});

// ---------- Economía: «nota mínima promedio de 8 (ocho) entre las tres instancias evaluativas integradoras» ----------

test('Economía: promedio 8 entre las tres integradoras → directa; 7,67 no; la regularidad («dos notas iguales superiores a seis») no se calcula', () => {
  const id = 'economia';
  assert.equal(regla(id).instancias, 3);
  assert.equal(regla(id).regular, undefined);
  assert.deepEqual(veredicto(id, notas(9, 8, 7)), ['cumple', undefined]);
  assert.deepEqual(veredicto(id, notas(8, 8, 7)), ['no-cumple', undefined]);
  assert.deepEqual(veredicto(id, notas(9, 9)), ['pendiente', undefined]);
  assert.ok(regla(id).verificar.some(v => /dos notas/.test(v)));
});

// ---------- Bases de Datos: «calificación igual o superior a siete (7) y un promedio general igual o superior a ocho (8)» / «igual o superior a seis (6)» ----------

test('Bases de Datos: dos instancias y el TFI con 7 o más y promedio 8 → directa; un 6 → solo regular; un 5 no regulariza', () => {
  const id = 'bases-datos';
  assert.deepEqual(veredicto(id, notas(8, 8, 8)), ['cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(7, 9, 8)), ['cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(10, 10, 6)), ['no-cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(7, 7, 9)), ['no-cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(5, 9, 9)), ['no-cumple', 'no-cumple']);
  assert.deepEqual(veredicto(id, notas(9, 9)), ['pendiente', 'pendiente']);
});

// ---------- Desarrollo de Software: «con nota mayor o igual a 8 (>= 8) en los 3 parciales» / «aprobar los 3 exámenes parciales» (6 = Aprobado) ----------

test('Desarrollo de Software: tres parciales con 8 → directa; un 7 → solo regular; un 5 no regulariza', () => {
  const id = 'desarrollo-software';
  assert.deepEqual(veredicto(id, notas(8, 9, 8)), ['cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(8, 7, 10)), ['no-cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(5, 9, 9)), ['no-cumple', 'no-cumple']);
  assert.deepEqual(veredicto(id, notas(9, 9)), ['pendiente', 'pendiente']);
});

test('Desarrollo de Software: con 8 o más en el recuperatorio integrador también se accede a la directa', () => {
  const id = 'desarrollo-software';
  const [a, b, c] = notas(9, 5, 8);
  const rec = ev('Recuperatorio integrador', 8, { tipo: 'recuperatorio', reemplazaA: b!.id });
  assert.deepEqual(veredicto(id, [a!, b!, c!, rec]), ['cumple', 'cumple']);
  assert.ok(falta(id, []).dependeDeVos.some(t => /prácticos/.test(t)));
});

// ---------- Comunicaciones de Datos: «igual o mayor a 4 (40%) y menor a 8 (80%)» / «igual o mayor a 8 (80%)» con el promedio de las 6 notas ----------

test('Comunicaciones de Datos: promedio de 6 notas 8 → directa; 4 → regular; 3,5 → libre', () => {
  const id = 'comunicacion-datos';
  assert.equal(regla(id).instancias, 6);
  assert.deepEqual(veredicto(id, notas(8, 8, 8, 8, 8, 8)), ['cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(9, 7, 8, 6, 8, 7)), ['no-cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(4, 4, 4, 4, 4, 4)), ['no-cumple', 'cumple']);
  assert.deepEqual(veredicto(id, notas(3, 4, 3, 4, 3, 4)), ['no-cumple', 'no-cumple']);
  assert.deepEqual(veredicto(id, notas(8, 8, 8)), ['pendiente', 'pendiente']);
  assert.ok(regla(id).verificar.some(v => /4/.test(v)));
});

// ---------- Análisis Numérico: «con un puntaje de 8 o mayor (no promedio)» en las 2 individuales y las 2 grupales ----------

test('Análisis Numérico: las 4 instancias con 8 → directa; un 7 no se promedia; no fija número para regularizar', () => {
  const id = 'analisis-numerico';
  assert.equal(regla(id).instancias, 4);
  assert.equal(regla(id).regular, undefined);
  assert.deepEqual(veredicto(id, notas(8, 9, 8, 10)), ['cumple', undefined]);
  assert.deepEqual(veredicto(id, notas(8, 9, 7, 10)), ['no-cumple', undefined]);
  assert.deepEqual(veredicto(id, notas(9, 9)), ['pendiente', undefined]);
});

// ---------- Diseño de Sistemas de Información: «3 instancias evaluativas aprobadas con nota 8 o superior», PPAI «8 o superior en cada una de las 3 presentaciones» y exposición «8 o superior» ----------

test('Diseño de Sistemas: 3 instancias, 3 presentaciones del PPAI y la exposición con 8 → directa; un 7 no; la regularidad no se calcula', () => {
  const id = 'diseno-sistemas-informacion';
  assert.equal(regla(id).instancias, 7);
  assert.equal(regla(id).regular, undefined);
  assert.deepEqual(veredicto(id, notas(8, 8, 9, 8, 10, 8, 9)), ['cumple', undefined]);
  assert.deepEqual(veredicto(id, notas(8, 8, 9, 8, 10, 7, 9)), ['no-cumple', undefined]);
  assert.deepEqual(veredicto(id, notas(9, 9, 9)), ['pendiente', undefined]);
  assert.ok(regla(id).verificar.some(v => /alguna/i.test(v)));
});

test('Diseño de Sistemas: con el recuperatorio de una instancia en 8 se llega a la directa', () => {
  const id = 'diseno-sistemas-informacion';
  const [a, b, c, ...resto] = notas(9, 6, 8, 8, 8, 8, 8);
  const rec = ev('Recuperatorio', 8, { tipo: 'recuperatorio', reemplazaA: b!.id });
  assert.deepEqual(veredicto(id, [a!, b!, c!, ...resto, rec]), ['cumple', undefined]);
});
