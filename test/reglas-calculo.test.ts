// Reglas de cátedra por puntos (Algoritmos) y por partes ponderadas (Álgebra): se calculan, pero siguen «a confirmar».
// Los casos salen del texto de cada planificación 2026 (planes/descargas/planificaciones/).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Evaluacion, ReglaCursada } from '../src/motor/tipos.ts';
import { validarReglas } from '../src/datos/validar.ts';
import { queFalta, seguimientoCursada, umbralesDeRegla } from '../src/vista/seguimiento.ts';
import { estructuraDeRegla } from '../src/vista/estructura.ts';
import { plan } from './ayuda.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const archivo = JSON.parse(readFileSync(join(raiz, 'datos/reglas/utn-frvm-isi-2026.json'), 'utf8'));
const reglas: ReglaCursada[] = archivo.reglas;
const regla = (id: string) => reglas.find(r => r.materiaId === id)!;

let n = 0;
const ev = (nombre: string, nota: number | null, extra: Partial<Evaluacion> = {}): Evaluacion => ({ id: `e${++n}`, nombre, tipo: 'otra', nota, ...extra });
const falta = (id: string, evaluaciones: Evaluacion[]) => queFalta(seguimientoCursada({ evaluaciones }, regla(id)), regla(id));

// ---------- Algoritmos y Estructuras de Datos: «Si el alumno logra el 80% o más de los puntos» ----------

const AED = 'algoritmos-estructuras-datos';
/** Una actividad que vale `puntos` de los 100, con su nota de 1 a 10 (la proporción obtenida). */
const act = (nombre: string, puntos: number, nota: number | null) => ev(nombre, nota, { peso: puntos });

test('AED: la regla es de puntos, se calcula y sigue a confirmar', () => {
  const r = regla(AED);
  assert.equal(r.tipo, 'puntos');
  assert.equal(r.puntosTotal, 100);
  assert.equal(r.promocion?.puntosMin, 80);
  assert.equal(r.regular, undefined); // la planificación no fija un mínimo para regularizar
  assert.ok(r.verificar.length > 0);
  const q = falta(AED, [act('Parcial 1', 50, 10)]);
  assert.equal(q.calculable, true);
  assert.equal(q.regular, undefined);
  assert.ok(q.dependeDeVos.some(t => /75 %/.test(t)));
});

test('AED: justo 80 de 100 puntos alcanza la aprobación directa', () => {
  const q = falta(AED, [act('Parcial 1', 50, 10), act('Parcial 2', 50, 6)]);
  assert.equal(q.promocion!.estado, 'cumple');
  assert.match(q.promocion!.detalles.join(' '), /80 de 100 puntos/);
  assert.match(q.promocion!.detalles.join(' '), /según la planificación 2026/);
});

test('AED: 79 de 100 con todo cargado no alcanza', () => {
  const q = falta(AED, [act('Parcial 1', 50, 10), act('Parcial 2', 50, 5.8)]);
  assert.equal(q.promocion!.estado, 'no-cumple');
  assert.match(q.promocion!.detalles.join(' '), /79 de 100 puntos/);
});

test('AED: con puntos todavía en juego dice cuántos faltan; si ya no se llega, lo dice', () => {
  const q = falta(AED, [act('Parcial 1', 50, 9)]);
  assert.equal(q.promocion!.estado, 'pendiente');
  assert.match(q.promocion!.detalles.join(' '), /te faltan 35 puntos y quedan 50 en juego/);

  const imposible = falta(AED, [act('Parcial 1', 60, 5)]);
  assert.equal(imposible.promocion!.estado, 'no-cumple');
  assert.match(imposible.promocion!.detalles.join(' '), /ya no se llega a 80/);
});

test('AED: sin saber cuántos puntos vale cada nota no se calcula ni se supone', () => {
  const q = falta(AED, [ev('Parcial 1', 9), ev('Parcial 2', 9)]);
  assert.equal(q.promocion!.estado, 'pendiente');
  assert.match(q.promocion!.detalles.join(' '), /cuántos puntos vale/);
  const vacio = falta(AED, []);
  assert.equal(vacio.promocion!.estado, 'pendiente');
  assert.match(vacio.promocion!.detalles.join(' '), /Todavía no cargaste notas/);
});

test('AED: un recuperatorio con nota ocupa los puntos del parcial que reemplaza', () => {
  const p1 = act('Parcial 1', 50, 5);
  const rec: Evaluacion = { id: 'rec-aed', nombre: 'Recuperatorio', tipo: 'recuperatorio', nota: 10, reemplazaA: p1.id };
  const q = falta(AED, [p1, act('Parcial 2', 50, 6), rec]);
  assert.equal(q.promocion!.estado, 'cumple');
});

// ---------- Álgebra y Geometría Analítica: tres RA ponderados ----------

const AGA = 'algebra-geometria-analitica';
const ra = (parte: string, nombre: string, peso: number, nota: number | null) => ev(nombre, nota, { parte, peso });
/** Notas de los tres RA con las ponderaciones de la planificación: RA1 80/20, RA2 70/30, RA3 100. */
const tresRA = (i1: number, c1: number, i2: number, c2: number, i3: number) => [
  ra('ra1', 'Actividad integradora 1', 80, i1), ra('ra1', 'Cuestionario 1', 20, c1),
  ra('ra2', 'Actividad integradora 2', 70, i2), ra('ra2', 'Cuestionario 2', 30, c2),
  ra('ra3', 'Actividad integradora 3', 100, i3),
];

test('AGA: la regla es por partes (RA 1, RA 2, RA 3), se calcula y sigue a confirmar', () => {
  const r = regla(AGA);
  assert.equal(r.tipo, 'partes');
  assert.deepEqual(r.partes!.map(p => [p.id, p.peso, p.min]), [['ra1', 1, 6], ['ra2', 1, 6], ['ra3', 1, 6]]);
  assert.deepEqual(r.partes![0]!.componentes!.map(c => c.peso), [80, 20]);
  assert.ok(r.verificar.length > 0);
  assert.deepEqual(umbralesDeRegla(r), { promocion: 7, regular: 6 });
});

test('AGA: todos los RA aprobados y promedio justo 7 → directa; 6,9 → solo regular', () => {
  // RA1 = 0,8·8 + 0,2·6 = 7,6; RA2 = 7; RA3 = 6,4 → promedio 7
  const justo = falta(AGA, tresRA(8, 6, 7, 7, 6.4));
  assert.equal(justo.calculable, true);
  assert.equal(justo.promocion!.estado, 'cumple');
  assert.equal(justo.regular!.estado, 'cumple');
  assert.match(justo.promocion!.detalles.join(' '), /según la planificación 2026/);

  const debajo = falta(AGA, tresRA(8, 6, 7, 7, 6.1)); // promedio 6,9
  assert.equal(debajo.promocion!.estado, 'no-cumple');
  assert.equal(debajo.regular!.estado, 'cumple');
});

test('AGA: un RA desaprobado impide la directa pero con dos aprobados y promedio 6 regulariza', () => {
  const q = falta(AGA, tresRA(8, 6, 7, 7, 5)); // 7,6 · 7 · 5 → promedio 6,53
  assert.equal(q.promocion!.estado, 'no-cumple');
  assert.match(q.promocion!.detalles.join(' '), /«RA 3» \(5\) no llega a 6/);
  assert.equal(q.regular!.estado, 'cumple');

  const dos = falta(AGA, tresRA(8, 8, 5, 5, 5)); // un solo RA aprobado
  assert.equal(dos.regular!.estado, 'no-cumple');
});

test('AGA: con un RA cargado dice cuánto hace falta en lo que queda', () => {
  const q = falta(AGA, [ra('ra1', 'Actividad integradora 1', 80, 8), ra('ra1', 'Cuestionario 1', 20, 8)]);
  assert.equal(q.promocion!.estado, 'pendiente');
  assert.match(q.promocion!.detalles.join(' '), /necesitás 6,5 en lo que falta/);
});

test('AGA: sin porcentajes en un RA ponderado, o con notas sin RA, no se supone nada', () => {
  const sinPeso = falta(AGA, [ev('Actividad integradora 1', 8, { parte: 'ra1' }), ev('Cuestionario 1', 4, { parte: 'ra1' })]);
  assert.equal(sinPeso.promocion!.estado, 'pendiente');
  assert.match(sinPeso.promocion!.detalles.join(' '), /80 %/);

  const sinParte = falta(AGA, [ev('Parcial', 9)]);
  assert.equal(sinParte.promocion!.estado, 'pendiente');
  assert.match(sinParte.promocion!.detalles.join(' '), /a qué parte \(RA 1, RA 2, RA 3\) corresponde cada nota/);
});

test('AGA: la estructura que sale de la regla usa los mismos ids de parte y las referencias de la planificación', () => {
  const e = estructuraDeRegla(regla(AGA));
  assert.ok(e);
  assert.deepEqual(e!.estructura.partes.map(p => p.id), ['ra1', 'ra2', 'ra3']);
  assert.equal(e!.estructura.minimoParte, 6);
  assert.deepEqual(e!.estructura.referencias, { promocion: 7, regular: 6 });
  assert.deepEqual(e!.evaluaciones.map(x => [x.parte, x.peso]), [[0, 80], [0, 20], [1, 70], [1, 30], [2, 100]]);
  assert.equal(estructuraDeRegla(regla(AED)), null);
});

// ---------- Análisis Matemático I: sigue como texto ----------

test('Análisis Matemático I sigue como texto: «6(siete)» y la tabla «otra forma» no se pueden calcular sin interpretar', () => {
  const r = regla('analisis-matematico-1');
  assert.equal(r.tipo, 'texto');
  assert.equal(falta('analisis-matematico-1', [ev('Parcial 1', 9)]).calculable, false);
});

// ---------- Validador ----------

test('el validador acepta las reglas nuevas y rechaza puntos y partes mal armados', () => {
  assert.deepEqual(validarReglas(archivo, plan).errores, []);
  const mala = { ...archivo, reglas: [
    { ...regla(AED), promocion: { puntosMin: 120 } },
    { ...regla(AGA), materiaId: 'fisica-1', partes: [{ ...regla(AGA).partes![0]!, componentes: [{ nombre: 'A', peso: 80 }, { nombre: 'B', peso: 10 }] }] },
    { ...regla(AGA), materiaId: 'ingles-1', regular: { promedioMin: 6, partesAprobadasMin: 4 } },
    { ...regla(AED), materiaId: 'logica-estructuras-discretas', promocion: { promedioMin: 8 } },
    { ...regla(AGA), materiaId: 'arquitectura-computadoras', partes: [] },
  ] };
  const e = validarReglas(mala, plan).errores.join('\n');
  assert.match(e, /algoritmos-estructuras-datos: promocion\.puntosMin debe estar entre 1 y 100/);
  assert.match(e, /fisica-1: parte ra1: los componentes suman 90 %, no 100/);
  assert.match(e, /ingles-1: regular\.partesAprobadasMin debe estar entre 1 y 3/);
  assert.match(e, /logica-estructuras-discretas: una regla de puntos necesita promocion\.puntosMin/);
  assert.match(e, /arquitectura-computadoras: una regla por partes necesita al menos una parte/);
});
