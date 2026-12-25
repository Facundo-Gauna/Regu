import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AYUDAS } from '../src/vista/ayuda.ts';

test('cada pantalla con ayuda tiene título y entre 3 y 5 pasos', () => {
  for (const nombre of ['inicio', 'materias', 'materia', 'plan', 'finales', 'cargar', 'progreso', 'planificar'] as const) {
    const a = AYUDAS[nombre];
    assert.ok(a && a.titulo, nombre);
    assert.ok(a.pasos.length >= 3 && a.pasos.length <= 5, `${nombre}: ${a.pasos.length} pasos`);
    for (const p of a.pasos) assert.ok(p.titulo && p.texto, nombre);
  }
});

test('la ayuda de la materia explica cómo cargar y organizar las notas con los nombres de los botones', () => {
  const t = AYUDAS.materia!.pasos.map(p => p.texto).join(' ');
  for (const boton of ['Cargar nota', 'Personalizar mis notas', 'Empezar de otra forma', 'Ajustar', 'Promocioné']) assert.ok(t.includes(boton), boton);
});

test('el recorrido de bienvenida es corto: 3 a 6 pasos de una o dos frases', async () => {
  const { pasosRecorrido } = await import('../src/vista/tutorial.ts');
  const pasos = pasosRecorrido('fisica-1');
  assert.ok(pasos.length >= 3 && pasos.length <= 6);
  for (const p of pasos) assert.ok(p.titulo && p.texto.length <= 120, p.titulo);
});
