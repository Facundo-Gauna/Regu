import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rutasDeNavegacion } from '../src/vista/sw-logica.ts';

const leer = (ruta: string) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');

test('la página pública de privacidad existe y dice lo que Google y la gente necesitan saber', () => {
  const html = leer('public/privacidad.html');
  for (const frase of ['drive.file', 'Limited Use', 'API Services User Data Policy', 'Desconectar', 'https://github.com/Facundo-Gauna/Regu', 'Contanos', 'Última actualización', 'lang="es-AR"']) {
    assert.ok(html.includes(frase), `falta «${frase}»`);
  }
  assert.doesNotMatch(html, /<script/i, 'es una página estática, sin scripts');
});

test('el service worker no deja que la navegación a /privacidad caiga en index.html', () => {
  const sw = leer('src/sw.ts');
  assert.match(sw, /denylist:\s*rutas\.excluidas/);
  assert.match(sw, /createHandlerBoundToURL\('privacidad\.html'\),\s*\{\s*allowlist:\s*\[rutas\.privacidad\]/);
  const rutas = rutasDeNavegacion('https://regu-utn-frvm.vercel.app/');
  assert.ok(rutas.excluidas.some(r => r.test('/privacidad')), '/privacidad no cae en index.html');
  assert.ok(rutas.privacidad.test('/privacidad'), '/privacidad va a privacidad.html');
});

test('Vercel sirve /privacidad con la página estática', () => {
  const v = JSON.parse(leer('vercel.json')) as { rewrites?: { source: string; destination: string }[] };
  assert.deepEqual(v.rewrites?.find(r => r.source === '/privacidad'), { source: '/privacidad', destination: '/privacidad.html' });
});

test('vite dev y preview sirven /privacidad', () => {
  assert.match(leer('vite.config.ts'), /\/privacidad/);
});

test('Ajustes enlaza a la página de privacidad', () => {
  assert.match(leer('src/app/pantallas/Ajustes.tsx'), /href="\/privacidad"/);
});

test('la privacidad cuenta qué manda el cuestionario de Contanos', () => {
  const html = leer('public/privacidad.html');
  for (const frase of ['¿Nos das una mano?', 'nombres de las materias']) assert.ok(html.includes(frase), `falta «${frase}»`);
});
