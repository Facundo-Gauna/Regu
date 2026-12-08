// Cursar con otra carrera (T5, S6): dónde se puede cursar cada materia y qué conviene adelantar el próximo cuatrimestre.
// Valen siempre las correlativas de la carrera propia (ISI, L9): la disponibilidad sale del motor, que usa el plan ISI.
// El horario es aproximado («puede cambiar») o «sin conocer»; el cuatrimestre de otra carrera es siempre «a confirmar».

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConsultaCalendario, evaluar, type DatosUsuario, type Fecha } from '../src/motor/index.ts';
import type { ArchivoOferta } from '../src/datos/oferta.ts';
import { listarItems } from '../src/vista/materias.ts';
import {
  CORRELATIVAS_PROPIAS,
  mensajeOferta,
  mostrarDondeCursar,
  ofertaProximoCuatrimestre,
  opcionesParaCursar,
  textoHorario,
  textoOpcion,
  textoSugerencia,
} from '../src/vista/oferta.ts';
import { mensajeDelDia, type EntradaMensajes } from '../src/vista/mensajes.ts';
import { aprobada, calendario, cursada, plan, regular, usuario } from './ayuda.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const oferta: ArchivoOferta = JSON.parse(readFileSync(join(raiz, 'datos/oferta/utn-frvm-2026.json'), 'utf8'));
const cal = new ConsultaCalendario(calendario);

/** Regularizó AM I y AGA en el 1C 2025: AM II (ISI 1C, Electrónica 2C) queda habilitada por las correlativas de ISI. */
const conBasicas = (): DatosUsuario => usuario([regular('analisis-matematico-1', 2025, '1C'), regular('algebra-geometria-analitica', 2025, '1C')]);
const items = (datos: DatosUsuario, hoy: Fecha) => listarItems(evaluar(plan, calendario, datos, hoy), plan);
const sugeridas = (datos: DatosUsuario, hoy: Fecha) =>
  ofertaProximoCuatrimestre({ items: items(datos, hoy), cal, hoy, oferta }).sugerencias.map(s => s.materiaId);
const PROMESA = /seguro|garantiz|sin dudas|confirmado|vas a poder/i;

test('opciones de AM II: Sistemas en el 1C (del plan) y Electrónica en el 2C, a confirmar y con horario aproximado', () => {
  const op = opcionesParaCursar('analisis-matematico-2', plan, oferta);
  // Mecánica y Química también la dan en el 1C (T6); Civil no tiene el régimen de AM II en su plan
  assert.deepEqual(op.map(o => [o.carrera, o.propia, o.cuatrimestre, o.aConfirmar]), [
    ['Sistemas', true, '1C', false],
    ['Electrónica', false, '2C', true],
    ['Mecánica', false, '1C', true],
    ['Química', false, '1C', true],
  ]);
  assert.equal(op[0]!.horarios, null);
  assert.deepEqual(op[1]!.horarios, [{ dia: 'mie', inicio: '14:00', fin: '17:20' }, { dia: 'vie', inicio: '14:00', fin: '17:20' }]);
  assert.equal(textoOpcion(op[0]!), '1C con Sistemas');
  assert.equal(textoOpcion(op[1]!), '2C con Electrónica (a confirmar)');
});

test('una materia que ninguna otra carrera dicta tiene solo la opción propia y no muestra «Dónde se puede cursar»', () => {
  const op = opcionesParaCursar('sistemas-operativos', plan, oferta);
  assert.deepEqual(op.map(o => o.carrera), ['Sistemas']);
  assert.equal(mostrarDondeCursar('no-cursada', op), false);
  // Sin oferta cargada (archivo roto), tampoco
  assert.equal(mostrarDondeCursar('no-cursada', opcionesParaCursar('analisis-matematico-2', plan, null)), false);
});

test('«Dónde se puede cursar» no aparece en una materia aprobada o regular, sí si falta cursarla', () => {
  const op = opcionesParaCursar('analisis-matematico-2', plan, oferta);
  assert.equal(mostrarDondeCursar('aprobada', op), false);
  assert.equal(mostrarDondeCursar('regular', op), false);
  assert.equal(mostrarDondeCursar('no-cursada', op), true);
  assert.equal(mostrarDondeCursar('recursar', op), true);
  assert.equal(CORRELATIVAS_PROPIAS, 'Valen las correlativas de tu carrera (Sistemas), aunque cursés con otra. Confirmalo con la facultad.');
});

test('horario: sin dato dice «sin conocer»; con dato, aproximado y que puede cambiar', () => {
  assert.equal(textoHorario(null), 'Horario: sin conocer');
  assert.equal(textoHorario([]), 'Horario: sin conocer');
  assert.equal(textoHorario([{ dia: 'vie', inicio: '14:00', fin: '17:20' }, { dia: 'mie', inicio: '14:00', fin: '17:20' }]), 'mié y vie 14:00–17:20 (aprox., puede cambiar)');
  assert.equal(textoHorario([{ dia: 'mar', inicio: '18:15', fin: '21:35' }]), 'mar 18:15–21:35 (aprox., puede cambiar)');
  assert.equal(
    textoHorario([{ dia: 'lun', inicio: '08:00', fin: '10:00' }, { dia: 'jue', inicio: '14:00', fin: '16:00' }]),
    'lun 08:00–10:00 y jue 14:00–16:00 (aprox., puede cambiar)',
  );
});

test('en el 1C (15/4/2026) se sugiere AM II en el 2C con Electrónica, porque Sistemas no la da en el 2C', () => {
  const r = ofertaProximoCuatrimestre({ items: items(conBasicas(), '2026-04-15'), cal, hoy: '2026-04-15', oferta });
  assert.deepEqual(r.proximo, { ciclo: 2026, cuatrimestre: '2C' });
  // Ing. y Sociedad (Sistemas 1C, sin correlativas) también: Química la da en el 2C (T6)
  assert.deepEqual(r.sugerencias.map(s => [s.materiaId, s.carrera, s.cuatrimestre]), [
    ['analisis-matematico-2', 'Electrónica', '2C'],
    ['ingenieria-sociedad', 'Química', '2C'],
  ]);
  assert.equal(textoSugerencia(r.sugerencias[0]!), 'Podrías cursar Análisis Matemático II en el 2C con Electrónica (a confirmar).');
});

test('en el 2C (15/9/2026) el próximo es el 1C 2027: Sistemas da AM II, así que no se sugiere', () => {
  assert.deepEqual(sugeridas(conBasicas(), '2026-09-15').includes('analisis-matematico-2'), false);
});

test('nunca se sugiere una materia que todavía no podés cursar por las correlativas de Sistemas', () => {
  // Sin AM I ni AGA, AM II no está habilitada aunque Electrónica la dé en el 2C; solo queda Ing. y Sociedad, que no pide correlativas
  assert.deepEqual(sugeridas(usuario([]), '2026-04-15'), ['ingenieria-sociedad']);
  // Probabilidad (ISI 2C, Electrónica 1C) pide AM I y AGA regulares: sin ellas no, con ellas sí, para el 1C 2027
  assert.equal(sugeridas(usuario([]), '2026-09-15').includes('probabilidad-estadistica'), false);
  assert.equal(sugeridas(conBasicas(), '2026-09-15').includes('probabilidad-estadistica'), true);
});

test('una materia aprobada, regular o que estás cursando no se sugiere', () => {
  const datos = usuario([aprobada('analisis-matematico-1', '2025-07-20'), aprobada('algebra-geometria-analitica', '2025-07-20'), aprobada('analisis-matematico-2', '2025-12-10')]);
  assert.equal(sugeridas(datos, '2026-04-15').includes('analisis-matematico-2'), false);
  const reg = usuario([regular('analisis-matematico-1', 2025, '1C'), regular('algebra-geometria-analitica', 2025, '1C'), regular('analisis-matematico-2', 2025, '1C')]);
  assert.equal(sugeridas(reg, '2026-04-15').includes('analisis-matematico-2'), false);
  const cursa = usuario([regular('analisis-matematico-1', 2025, '1C'), regular('algebra-geometria-analitica', 2025, '1C'), { materiaId: 'analisis-matematico-2', cursadas: [cursada(2026, '1C', 'cursando')], finales: [] }]);
  assert.equal(sugeridas(cursa, '2026-04-15').includes('analisis-matematico-2'), false);
});

test('sin oferta no hay sugerencias ni mensaje', () => {
  const r = ofertaProximoCuatrimestre({ items: items(conBasicas(), '2026-04-15'), cal, hoy: '2026-04-15', oferta: null });
  assert.deepEqual(r.sugerencias, []);
  assert.equal(mensajeOferta(r), null);
});

test('mensaje del día: uno solo que resume, con id por cuatrimestre, sin prometer nada', () => {
  const todas = ofertaProximoCuatrimestre({ items: items(conBasicas(), '2026-04-15'), cal, hoy: '2026-04-15', oferta });
  const r = { ...todas, sugerencias: todas.sugerencias.filter(s => s.materiaId === 'analisis-matematico-2') };
  const m = mensajeOferta(r)!;
  assert.equal(m.id, 'otra-carrera-2026-2c');
  assert.equal(m.titulo, 'Podrías cursar Análisis Matemático II en el 2C con Electrónica');
  assert.match(m.texto, /a confirmar/);
  assert.match(m.texto, /correlativas de Sistemas/);
  assert.doesNotMatch(`${m.titulo} ${m.texto}`, PROMESA);
  // Con varias, un solo mensaje que las nombra
  const dos = mensajeOferta({ proximo: r.proximo, sugerencias: [r.sugerencias[0]!, { ...r.sugerencias[0]!, materiaId: 'x', nombre: 'Otra Materia' }] })!;
  assert.equal(dos.id, 'otra-carrera-2026-2c');
  assert.equal(dos.titulo, 'Podrías adelantar 2 materias en el 2C con otra carrera');
  assert.match(dos.texto, /Análisis Matemático II con Electrónica y Otra Materia con Electrónica/);
  assert.match(dos.texto, /a confirmar/);
  assert.doesNotMatch(`${dos.titulo} ${dos.texto}`, PROMESA);
});

test('mensajes: aparece solo si se pasa la oferta (los avisos con la app cerrada no cambian) y se puede descartar', () => {
  const hoy = '2026-04-15';
  const datos = conBasicas();
  const base: EntradaMensajes = { cal, resumen: evaluar(plan, calendario, datos, hoy), datos, hoy, region: 'cordoba' };
  assert.equal(mensajeDelDia(base), null, 'sin oferta, como en los avisos con la app cerrada, no hay mensaje');
  assert.equal(mensajeDelDia({ ...base, oferta, plan })?.id, 'otra-carrera-2026-2c');
  assert.equal(mensajeDelDia({ ...base, oferta, plan, descartados: ['otra-carrera-2026-2c'] }), null, 'descartado no vuelve');
  // Sin nada habilitado para adelantar (Ing. y Sociedad ya regular), no hay mensaje
  const vacio = usuario([regular('ingenieria-sociedad', 2025, '1C')]);
  assert.equal(mensajeDelDia({ cal, resumen: evaluar(plan, calendario, vacio, hoy), datos: vacio, hoy, oferta, plan }), null);
});
