// Las lecturas de texto pegado (importar), el user agent y la configuración no se traban con entradas patológicas:
// largas tiras de espacios, barras o dígitos que no terminan de calzar. Antes había expresiones regulares con
// retroceso supralineal (SonarCloud S5852) que con estas entradas tardaban segundos o minutos.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerExamenes, leerCursando } from '../src/vista/importar/autogestion.ts';
import { detectarPagina } from '../src/vista/importar/detectar.ts';
import { limpiarNombreCurso } from '../src/vista/importar/materias.ts';
import { parsearHtml, textoConLineas } from '../src/vista/importar/html.ts';
import { resumirNavegador } from '../src/vista/feedback.ts';
import { manejar } from '../api/feedback.ts';

const LIMITE_MS = 500;
const N = 60_000;

function rapido<T>(nombre: string, f: () => T): T {
  const inicio = performance.now();
  const r = f();
  const ms = performance.now() - inicio;
  assert.ok(ms < LIMITE_MS, `${nombre} tardó ${Math.round(ms)} ms`);
  return r;
}

test('exámenes de autogestión: un renglón con muchos espacios y sin nota se lee rápido y no se importa', () => {
  const r = rapido('leerExamenes', () => leerExamenes(`01-03-2026 a${' '.repeat(N)}b`));
  assert.equal(r.finales.length, 0);
});

test('cursando de autogestión: un renglón con muchos espacios y sin «Plan:» completo se lee rápido', () => {
  const r = rapido('leerCursando', () => leerCursando(`Materia${' '.repeat(N)}Plan: 2023 x`));
  assert.deepEqual(r.materias, []);
});

test('detectar la página: un texto con fechas y muchos espacios sin nota se clasifica rápido', () => {
  const texto = `01-03-2026 a${' '.repeat(N)}b`;
  assert.equal(rapido('detectarPagina', () => detectarPagina(texto)), 'desconocida');
});

test('nombre del curso: una tira larga de guiones y espacios en el medio se limpia rápido', () => {
  const nombre = `Física${' -'.repeat(N)} I`;
  assert.match(rapido('limpiarNombreCurso', () => limpiarNombreCurso(nombre)), /^Física .* I$/);
});

test('texto con renglones: muchos espacios seguidos sin tabulación se recortan rápido', () => {
  const doc = parsearHtml(`<p>a${'<b> </b>'.repeat(N)}b</p>`);
  assert.equal(rapido('textoConLineas', () => textoConLineas(doc)), `a${' '.repeat(N)}b`);
});

test('navegador: un user agent con muchos «Version/» sin «Safari» se resume rápido', () => {
  assert.equal(rapido('resumirNavegador', () => resumirNavegador('Version/1 '.repeat(N / 4))), 'Desconocido');
});

test('feedback: un origen configurado con muchas barras en el medio no traba la función', async () => {
  const req = new Request('https://regu.example/api/feedback', { method: 'POST', headers: { origin: 'https://otro.example' }, body: '{}' });
  const inicio = performance.now();
  const r = await manejar(req, { ORIGENES_PERMITIDOS: `https://a${'/'.repeat(N)}b` } as never, { fetch, limitar: () => true });
  assert.ok(performance.now() - inicio < LIMITE_MS);
  assert.equal(r.status, 403);
});
