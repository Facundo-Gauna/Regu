// Avisos con la app cerrada (S9, T12): el service worker decide qué notificar con los datos del dispositivo.
// La decisión es una función pura sobre el mensaje del día de Inicio; acá se prueban sus reglas y la lectura de IndexedDB.

import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ConsultaCalendario, evaluar, type DatosUsuario, type Fecha } from '../src/motor/index.ts';
import type { Preferencias } from '../src/datos/almacen.ts';
import { avisoDelDia, type EntradaAviso } from '../src/vista/avisos.ts';
import { mensajeDelDia, regionDe } from '../src/vista/mensajes.ts';
import { aprobada, calendario, plan, usuario } from './ayuda.ts';

const datos = (): DatosUsuario => usuario([aprobada('analisis-matematico-1', '2026-07-22', 8)]);
const activos: Preferencias = { avisosActivos: true };

function entrada(hoy: Fecha, extra: Partial<EntradaAviso> = {}): EntradaAviso {
  return { plan, calendario, datos: datos(), prefs: activos, hoy, ...extra };
}

test('con avisos activos, notifica el mensaje del día de Inicio, con su ruta', () => {
  // 14/7/2026: inscripción a finales abierta
  const a = avisoDelDia(entrada('2026-07-14'))!;
  assert.equal(a.id, 'insc-final-2026-07-a');
  assert.match(a.texto, /22 jul/);
  assert.equal(a.ruta, '#/finales');
  assert.ok(a.titulo.length > 0 && a.titulo.length <= 60 && a.texto.length <= 140);
});

test('sin mensaje del día no hay aviso', () => {
  assert.equal(avisoDelDia(entrada('2026-10-15')), null);
});

test('los avisos apagados (o nunca activados) no notifican', () => {
  assert.equal(avisoDelDia(entrada('2026-07-14', { prefs: {} })), null);
  assert.equal(avisoDelDia(entrada('2026-07-14', { prefs: { avisosActivos: false } })), null);
});

test('el modo ejemplo nunca notifica', () => {
  assert.equal(avisoDelDia(entrada('2026-07-14', { ejemplo: true })), null);
});

test('sin datos guardados no hay aviso', () => {
  assert.equal(avisoDelDia(entrada('2026-07-14', { datos: null })), null);
});

test('un mensaje cerrado en Inicio no se notifica', () => {
  const prefs: Preferencias = { avisosActivos: true, mensajesDescartados: ['insc-final-2026-07-a'] };
  assert.equal(avisoDelDia(entrada('2026-07-14', { prefs })), null);
  // 10/12/2026: con la inscripción cerrada en Inicio, el siguiente es el balance del año
  const dic: Preferencias = { avisosActivos: true, mensajesDescartados: ['insc-final-2026-12-a'] };
  assert.equal(avisoDelDia(entrada('2026-12-10', { prefs: dic }))?.id, 'balance-2026');
});

test('no repite el último aviso mostrado; uno nuevo sí sale', () => {
  assert.equal(avisoDelDia(entrada('2026-07-14', { notificados: ['insc-final-2026-07-a'] })), null);
  assert.equal(avisoDelDia(entrada('2026-07-28', { notificados: ['insc-final-2026-07-a'] }))?.id, 'insc-final-2026-08-a');
});

test('usa la fecha real: la fecha simulada de Ajustes no cambia el aviso', () => {
  const prefs: Preferencias = { avisosActivos: true, fechaSimulada: '2026-12-20' };
  assert.equal(avisoDelDia(entrada('2026-07-14', { prefs }))?.id, 'insc-final-2026-07-a');
});

test('tras 14 días sin abrir la app recuerda volver (no dice «¡Volviste!»)', () => {
  const prefs: Preferencias = { avisosActivos: true, ultimaVisita: '2026-09-30' };
  const a = avisoDelDia(entrada('2026-10-15', { prefs }))!;
  assert.equal(a.id, 'volviste-2026-09-30');
  assert.doesNotMatch(`${a.titulo} ${a.texto}`, /volviste/i);
  assert.match(a.texto, /15 días/);
  assert.ok(a.titulo.length <= 60 && a.texto.length <= 140, `largo: ${a.titulo} / ${a.texto}`);
  assert.equal(a.ruta, '#/cargar');
  assert.equal(avisoDelDia(entrada('2026-10-15', { prefs: { avisosActivos: true, ultimaVisita: '2026-10-02' } })), null, '13 días no alcanza');
  assert.equal(avisoDelDia(entrada('2026-10-20', { prefs, notificados: ['volviste-2026-09-30'] })), null, 'un solo recordatorio por ausencia');
});

test('mismo texto que el mensaje de Inicio, con el tono de la región', () => {
  const a = avisoDelDia(entrada('2026-07-14'))!;
  const hoy: Fecha = '2026-07-14';
  const m = mensajeDelDia({ cal: new ConsultaCalendario(calendario), resumen: evaluar(plan, calendario, datos(), hoy), datos: datos(), hoy, region: regionDe(plan.institucion.facultad) })!;
  assert.equal(a.titulo, m.titulo);
  assert.equal(a.texto, m.texto);
});

// ---- Lectura para el service worker (mismo IndexedDB que la app) ----

test('el service worker lee datos, preferencias viejas (sin campos de avisos) y anota el último aviso', async () => {
  const idb = await import('../src/app/almacen-idb.ts');
  const almacen = await idb.crearAlmacen();
  assert.equal(almacen.persistente, true);
  assert.deepEqual(await idb.leerParaAvisos(), { datos: null, prefs: {}, notificados: [] });

  await almacen.guardarUsuario(datos());
  const viejas = { tema: 'oscuro', mensajesDescartados: ['balance-2025'] } as Preferencias;
  await almacen.guardarPrefs(viejas);
  const leido = (await idb.leerParaAvisos())!;
  assert.deepEqual(leido.prefs, viejas);
  assert.equal(leido.datos?.materias.length, 1);
  assert.deepEqual(leido.notificados, []);

  await idb.anotarAvisoNotificado('insc-final-2026-07-a');
  await idb.anotarAvisoNotificado('balance-2026');
  await idb.anotarAvisoNotificado('balance-2026'); // repetido: no se duplica
  assert.deepEqual((await idb.leerParaAvisos())!.notificados, ['insc-final-2026-07-a', 'balance-2026']);
  // Anotar el aviso no toca las preferencias de la app
  assert.deepEqual(await almacen.cargarPrefs(), viejas);
});


test('un aviso ya mostrado no vuelve aunque en el medio haya salido otro', () => {
  // Ausencia → inscripción (que tiene prioridad) → ausencia otra vez: la ausencia ya se mostró
  const prefs: Preferencias = { avisosActivos: true, ultimaVisita: '2026-06-20' };
  assert.equal(avisoDelDia(entrada('2026-07-14', { prefs, notificados: ['volviste-2026-06-20', 'insc-final-2026-07-a'] })), null);
});
