// Cursar con otra carrera desde cualquier plan (T7, S3): Electrónica (cursar con Sistemas u otras) e ISI 2008.
// Valen siempre las correlativas del plan propio; el cuatrimestre propio sale del plan propio.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConsultaCalendario, evaluar, type Plan } from '../src/motor/index.ts';
import { cargarOferta } from '../src/datos/oferta.ts';
import { cumpleFiltro, listarItems } from '../src/vista/materias.ts';
import { carreraPropia, correlativasPropias, mensajeOferta, ofertaProximoCuatrimestre, opcionesParaCursar, textoOpcion } from '../src/vista/oferta.ts';
import { calendario, plan as isi2023, regular, usuario } from './ayuda.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const json = (r: string) => JSON.parse(readFileSync(join(raiz, r), 'utf8'));
const planElec: Plan = json('datos/planes/utn-frvm-electronica-2023.json');
const planIsi08: Plan = json('datos/planes/utn-frvm-isi-2008.json');
const ofIsi23 = cargarOferta(json('datos/oferta/utn-frvm-2026.json'), isi2023);
const ofIsi08 = cargarOferta(json('datos/oferta/utn-frvm-isi-2008-2026.json'), planIsi08);
const ofElec = cargarOferta(json('datos/oferta/utn-frvm-electronica-2026.json'), planElec);
const cal = new ConsultaCalendario(calendario);

test('las tres ofertas de prueba cargan', () => {
  assert.ok(ofIsi23.ok && ofIsi08.ok && ofElec.ok);
});

test('la carrera propia sale del plan: «Sistemas» para ISI, «Electrónica» para Electrónica', () => {
  assert.equal(carreraPropia(isi2023), 'Sistemas');
  assert.equal(carreraPropia(planIsi08), 'Sistemas');
  assert.equal(carreraPropia(planElec), 'Electrónica');
  assert.equal(correlativasPropias('Electrónica'), 'Valen las correlativas de tu carrera (Electrónica), aunque cursés con otra. Confirmalo con la facultad.');
  assert.equal(correlativasPropias('Sistemas'), 'Valen las correlativas de tu carrera (Sistemas), aunque cursés con otra. Confirmalo con la facultad.');
});

test('Electrónica: AM I se puede cursar con Sistemas, con el cuatrimestre del plan ISI, a confirmar', () => {
  const op = opcionesParaCursar('analisis-matematico-1', planElec, ofElec.ok ? ofElec.oferta : null);
  assert.deepEqual(op.slice(0, 2).map(o => textoOpcion(o)), ['1C con Electrónica', '1C con Sistemas (a confirmar)']);
  assert.equal(op[1]!.horarios, null);
  const am2 = opcionesParaCursar('analisis-matematico-2', planElec, ofElec.ok ? ofElec.oferta : null);
  assert.equal(textoOpcion(am2[0]!), '2C con Electrónica');
  assert.equal(textoOpcion(am2[1]!), '1C con Sistemas (a confirmar)');
  assert.equal(am2[1]!.horarios, null);
  assert.ok(am2.slice(2).every(o => o.carrera !== 'Electrónica' && o.carrera !== 'Sistemas'));
});

test('Electrónica: una materia propia que nadie más dicta no ofrece nada, y no se inventan horarios', () => {
  assert.deepEqual(opcionesParaCursar('tecnicas-digitales-1', planElec, ofElec.ok ? ofElec.oferta : null).map(o => o.carrera), ['Electrónica']);
  if (!ofElec.ok) return;
  for (const o of ofElec.oferta.ofertas.filter(x => x.carrera === 'sistemas')) assert.equal(o.horarios, null);
});

test('ISI 2008 ve las mismas ofertas que ISI 2023 para las materias compartidas', () => {
  assert.ok(ofIsi23.ok && ofIsi08.ok);
  const o23 = (ofIsi23.ok ? ofIsi23.oferta.ofertas : []).filter(o => planIsi08.materias.some(m => m.id === o.materiaId));
  assert.deepEqual(ofIsi08.ok ? ofIsi08.oferta.ofertas : [], o23);
  const otras = (id: string, p: Plan, of: typeof ofIsi23) => opcionesParaCursar(id, p, of.ok ? of.oferta : null).filter(o => !o.propia);
  assert.deepEqual(otras('analisis-matematico-2', planIsi08, ofIsi08), otras('analisis-matematico-2', isi2023, ofIsi23));
});

test('los mensajes usan la carrera propia: «Electrónica no la da en el 2C, pero Sistemas sí»', () => {
  const datos = usuario([regular('analisis-matematico-1', 2025, '1C'), regular('algebra-geometria-analitica', 2025, '1C')]);
  const hoy = '2026-09-15'; // el próximo es el 1C 2027: Electrónica da AM II en el 2C, Sistemas en el 1C
  const oferta = { ...(ofElec.ok ? ofElec.oferta : null)!, carreraPropia: 'Electrónica' };
  const r = ofertaProximoCuatrimestre({ items: listarItems(evaluar(planElec, calendario, datos, hoy), planElec), cal, hoy, oferta });
  const am2 = r.sugerencias.filter(s => s.materiaId === 'analisis-matematico-2');
  assert.deepEqual(am2.map(s => s.carrera), ['Sistemas', 'Mecánica', 'Química']);
  const m = mensajeOferta({ ...r, sugerencias: [am2[0]!] })!;
  assert.match(m.texto, /^Electrónica no la da en el 1C, pero Sistemas sí\. /);
  assert.match(m.texto, /Valen las correlativas de Electrónica\./);
  assert.doesNotMatch(m.texto, /correlativas de Sistemas/);
});

test('nunca se sugiere una materia que no podés cursar por las correlativas de Electrónica', () => {
  const hoy = '2026-09-15';
  const oferta = ofElec.ok ? ofElec.oferta : null;
  const sug = (datos: ReturnType<typeof usuario>) =>
    ofertaProximoCuatrimestre({ items: listarItems(evaluar(planElec, calendario, datos, hoy), planElec), cal, hoy, oferta }).sugerencias.map(s => s.materiaId);
  const habilitadas = new Set(listarItems(evaluar(planElec, calendario, usuario([]), hoy), planElec).filter(i => i.clase === 'materia' && cumpleFiltro(i, 'habilitadas')).map(i => i.id));
  for (const id of sug(usuario([]))) assert.ok(habilitadas.has(id), id);
  assert.equal(sug(usuario([])).includes('analisis-matematico-2'), false);
});
