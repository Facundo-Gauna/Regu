// Animaciones suaves (0.5, T5 / S4): cuándo se festeja una aprobación.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { debeCelebrar, DURACION_CELEBRACION_MS } from '../src/app/celebracion.ts';

test('festeja al pasar a aprobada desde cualquier otro estado', () => {
  for (const antes of ['cursando', 'regular', 'libre', 'sin-cursar']) assert.equal(debeCelebrar(antes, 'aprobada'), true);
});

test('no festeja al abrir la materia ni si ya estaba aprobada', () => {
  assert.equal(debeCelebrar(undefined, 'aprobada'), false);
  assert.equal(debeCelebrar('aprobada', 'aprobada'), false);
});

test('no festeja otros cambios de estado, ni perder la aprobación', () => {
  assert.equal(debeCelebrar('cursando', 'regular'), false);
  assert.equal(debeCelebrar('aprobada', 'regular'), false);
});

test('el festejo dura como mucho 1,2 s', () => {
  assert.ok(DURACION_CELEBRACION_MS <= 1200);
});
