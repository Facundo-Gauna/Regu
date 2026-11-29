// El recorrido de bienvenida: pasos sobre la app real, en el orden acordado, y la tarjeta que no tapa lo resaltado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pasosRecorrido, ubicarTarjeta, TOTAL_PASOS } from '../src/vista/tutorial.ts';
import { parseRuta } from '../src/vista/rutas.ts';

test('el recorrido pasa por Inicio, Plan, una materia, Finales, Calendario y el botón de ayuda, en ese orden', () => {
  const pasos = pasosRecorrido('fisica-1');
  assert.deepEqual(pasos.map(p => parseRuta(p.ruta).nombre), ['inicio', 'plan', 'materia', 'finales', 'calendario', 'inicio']);
  assert.deepEqual(parseRuta(pasos[2]!.ruta), { nombre: 'materia', id: 'fisica-1' });
  assert.equal(TOTAL_PASOS, pasos.length);
});

test('cada paso señala un elemento que existe aun sin datos y dice algo corto', () => {
  const pasos = pasosRecorrido('fisica-1');
  assert.deepEqual(pasos.map(p => p.selector), [
    '.contenido .seccion',
    '.mapa-marco',
    'nav.pestanias',
    '.mes',
    '.segmentado:has(input[name="vista-calendario"])',
    '.cabecera .ayuda-boton, .nav .nav__ayuda',
  ]);
  for (const p of pasos) {
    assert.ok(p.titulo.length > 0 && p.titulo.length <= 40, p.titulo);
    assert.ok(p.texto.length > 0 && p.texto.length <= 120 && !p.texto.includes('\n'), p.titulo);
  }
});

test('la tarjeta va debajo de lo resaltado si entra, si no arriba, y nunca sale de la pantalla', () => {
  // Elemento arriba: la tarjeta va debajo
  assert.equal(ubicarTarjeta({ top: 100, bottom: 200 }, 150, 800), 212);
  // Elemento abajo: la tarjeta va arriba
  assert.equal(ubicarTarjeta({ top: 600, bottom: 700 }, 150, 800), 600 - 12 - 150);
  // Elemento más alto que la pantalla: la tarjeta queda dentro, abajo
  assert.equal(ubicarTarjeta({ top: -50, bottom: 900 }, 150, 800), 800 - 12 - 150);
  // Sin elemento: abajo
  assert.equal(ubicarTarjeta(null, 150, 800), 800 - 12 - 150);
});
