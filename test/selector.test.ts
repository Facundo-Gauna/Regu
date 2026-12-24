// Selector propio (0.5, T3 / S3): la lógica pura de navegación con teclado y búsqueda al tipear.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  aplanar, buscarPorTexto, moverActiva, primeraHabilitada, ultimaHabilitada, type ItemSelector,
} from '../src/app/selector-logica.ts';

const items: ItemSelector[] = [
  { valor: '', etiqueta: 'No importar' },
  { grupo: 'Materias', opciones: [{ valor: 'a', etiqueta: 'Álgebra' }, { valor: 'b', etiqueta: 'Análisis', deshabilitada: true }, { valor: 'c', etiqueta: 'Física' }] },
  { grupo: 'Electivas', opciones: [{ valor: 'd', etiqueta: 'Física II' }, { valor: 'e', etiqueta: 'Redes', deshabilitada: true }] },
];
const ops = aplanar(items);

test('aplanar deja las opciones en orden de pantalla, sin los grupos', () => {
  assert.deepEqual(ops.map(o => o.valor), ['', 'a', 'b', 'c', 'd', 'e']);
});

test('primera y última habilitada saltean las deshabilitadas', () => {
  assert.equal(primeraHabilitada(ops), 0);
  assert.equal(ultimaHabilitada(ops), 4);
  assert.equal(primeraHabilitada([{ valor: 'x', etiqueta: 'X', deshabilitada: true }]), -1);
  assert.equal(ultimaHabilitada([]), -1);
});

test('moverActiva salta deshabilitadas y se frena en los extremos', () => {
  assert.equal(moverActiva(ops, 1, 1), 3);
  assert.equal(moverActiva(ops, 3, -1), 1);
  assert.equal(moverActiva(ops, 4, 1), 4);
  assert.equal(moverActiva(ops, 0, -1), 0);
  assert.equal(moverActiva(ops, 0, 10), 4);
  assert.equal(moverActiva(ops, 4, -10), 0);
});

test('moverActiva sin opción activa arranca por un extremo; sin opciones habilitadas devuelve -1', () => {
  assert.equal(moverActiva(ops, -1, 1), 0);
  assert.equal(moverActiva(ops, -1, -1), 4);
  assert.equal(moverActiva([{ valor: 'x', etiqueta: 'X', deshabilitada: true }], 0, 1), -1);
});

test('buscarPorTexto busca el prefijo, sin importar tildes ni mayúsculas, y no elige deshabilitadas', () => {
  assert.equal(buscarPorTexto(ops, 'alg', 0), 1);
  assert.equal(buscarPorTexto(ops, 'ÁLG', 0), 1);
  assert.equal(buscarPorTexto(ops, 'ana', 0), -1);
  assert.equal(buscarPorTexto(ops, 'red', 0), -1);
  assert.equal(buscarPorTexto(ops, 'fisica i', 0), 4);
  assert.equal(buscarPorTexto(ops, '', 0), -1);
});

test('buscarPorTexto con una letra repetida rota entre las que empiezan igual', () => {
  assert.equal(buscarPorTexto(ops, 'f', 0), 3);
  assert.equal(buscarPorTexto(ops, 'ff', 3), 4);
  assert.equal(buscarPorTexto(ops, 'fff', 4), 3);
});
