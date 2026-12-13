// Base para varios planes (T4): registro con validación por plan, plan del perfil con respaldo al de por defecto
// y backups por plan. Se prueba el registro puro (src/datos/planes.ts) con los archivos reales y un plan sintético.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogoDe, crearRegistro, PLAN_POR_DEFECTO, referenciaDe, type EntradaPlan } from '../src/datos/planes.ts';
import { avisoCambioDeCarrera, argumentosPerfil, planDeBienvenida } from '../src/vista/planes.ts';
import { datosEjemplo } from '../src/datos/ejemplo.ts';
import { crearBackup, leerBackup, usuarioVacio } from '../src/datos/backup.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const json = (r: string) => JSON.parse(readFileSync(join(raiz, r), 'utf8'));
const planIsi = json('datos/planes/utn-frvm-isi-2023.json');
const reglasIsi = json('datos/reglas/utn-frvm-isi-2026.json');
const ofertaIsi = json('datos/oferta/utn-frvm-2026.json');
const calendario = json('datos/calendarios/utn-frvm-2026-27.json');

const entradaIsi: EntradaPlan = { id: 'utn-frvm-isi-2023', plan: planIsi, reglas: reglasIsi, oferta: ofertaIsi };
/** Un plan chico y distinto, registrado como lo haría un plan nuevo. */
const planOtro = { ...structuredClone(planIsi), id: 'utn-test-2030' };
const entradaOtro: EntradaPlan = { id: 'utn-test-2030', plan: planOtro };

test('el plan por defecto sigue siendo ISI 2023', () => {
  assert.equal(PLAN_POR_DEFECTO, 'utn-frvm-isi-2023');
  const r = referenciaDe(crearRegistro([entradaIsi], calendario), undefined);
  assert.ok(r.ok);
  assert.equal(r.planId, 'utn-frvm-isi-2023');
  assert.ok(r.reglas.length > 0);
  assert.ok(r.oferta);
  assert.equal(r.avisos.some(a => a.includes('se usa')), false);
});

test('un plan inválido se excluye con sus errores y los demás siguen', () => {
  const roto = { ...structuredClone(planIsi), id: 'utn-roto', materias: 'no es una lista' };
  const reg = crearRegistro([entradaIsi, { id: 'utn-roto', plan: roto }, entradaOtro], calendario);
  assert.deepEqual(reg.planes.map(p => p.id), ['utn-frvm-isi-2023', 'utn-test-2030']);
  assert.equal(reg.excluidos.length, 1);
  assert.equal(reg.excluidos[0]!.id, 'utn-roto');
  assert.ok(reg.excluidos[0]!.errores.length > 0);
  assert.ok(reg.excluidos[0]!.errores.every(e => e.startsWith('Plan utn-roto:')));
  assert.equal(catalogoDe(reg).buscar('utn-roto'), undefined);
});

test('un id de registro distinto del id del archivo excluye el plan', () => {
  const reg = crearRegistro([{ id: 'otro-id', plan: planIsi }], calendario);
  assert.equal(reg.planes.length, 0);
  assert.equal(reg.excluidos.length, 1);
});

test('reglas inválidas se descartan con aviso sin tirar el plan; oferta inválida también', () => {
  const reglasRotas = { ...structuredClone(reglasIsi), planId: 'otro-plan' };
  const ofertaRota = { ...structuredClone(ofertaIsi), planId: 'otro-plan' };
  const reg = crearRegistro([{ id: 'utn-frvm-isi-2023', plan: planIsi, reglas: reglasRotas, oferta: ofertaRota }], calendario);
  assert.equal(reg.planes.length, 1);
  assert.equal(reg.excluidos.length, 0);
  const p = reg.planes[0]!;
  assert.deepEqual(p.reglas, []);
  assert.equal(p.oferta, null);
  assert.ok(p.avisos.some(a => a.includes('se descartaron las reglas')));
  assert.ok(p.avisosOferta.some(a => a.includes('se descartó la oferta')));
  const r = referenciaDe(reg, 'utn-frvm-isi-2023');
  assert.ok(r.ok);
  assert.ok(r.avisos.some(a => a.includes('se descartaron las reglas')));
});

test('un plan sin reglas ni oferta es válido', () => {
  const r = referenciaDe(crearRegistro([entradaOtro], calendario), 'utn-test-2030');
  assert.ok(r.ok);
  assert.deepEqual(r.reglas, []);
  assert.equal(r.oferta, null);
  assert.equal(r.plan.id, 'utn-test-2030');
});

test('perfil con planId desconocido o vacío usa el plan por defecto con aviso; uno registrado usa el suyo', () => {
  const reg = crearRegistro([entradaIsi, entradaOtro], calendario);
  const desconocido = referenciaDe(reg, 'utn-nada-1999');
  assert.ok(desconocido.ok);
  assert.equal(desconocido.planId, PLAN_POR_DEFECTO);
  assert.ok(desconocido.avisos.some(a => a.includes("'utn-nada-1999'") && a.includes(PLAN_POR_DEFECTO)));
  const vacio = referenciaDe(reg, '');
  assert.ok(vacio.ok);
  assert.equal(vacio.planId, PLAN_POR_DEFECTO);
  assert.ok(vacio.avisos.some(a => a.includes('no indica el plan')));
  const otro = referenciaDe(reg, 'utn-test-2030');
  assert.ok(otro.ok);
  assert.equal(otro.planId, 'utn-test-2030');
  assert.equal(otro.avisos.some(a => a.includes('se usa')), false);
});

test('si el plan por defecto es inválido no hay referencia y se ven sus errores; un calendario inválido tampoco', () => {
  const roto = { ...structuredClone(planIsi), materias: 7 };
  const sinDefecto = referenciaDe(crearRegistro([{ id: PLAN_POR_DEFECTO, plan: roto }, entradaOtro], calendario), 'utn-frvm-isi-2023');
  assert.ok(!sinDefecto.ok);
  assert.ok(sinDefecto.errores.length > 0);
  const sinCal = referenciaDe(crearRegistro([entradaIsi], { id: 'x' }), undefined);
  assert.ok(!sinCal.ok);
  assert.ok(sinCal.errores.every(e => e.startsWith('Calendario:')));
});

test('backup viejo (v1 y v2) de ISI 2023 carga sin avisos nuevos con el catálogo', () => {
  const cat = catalogoDe(crearRegistro([entradaIsi, entradaOtro], calendario));
  const datos = usuarioVacio('utn-frvm-isi-2023', 'utn-frvm-2026-27', 2024);
  for (const schemaVersion of [1, 2]) {
    const b = { ...crearBackup(datos), schemaVersion };
    const sin = leerBackup(b, planIsi);
    const con = leerBackup(b, cat);
    assert.ok(sin.ok && con.ok);
    assert.deepEqual(con.avisos, sin.avisos);
    assert.deepEqual(con.datos, sin.datos);
    assert.deepEqual(con.avisos, []);
  }
});

test('backup de un plan no registrado es un error claro', () => {
  const cat = catalogoDe(crearRegistro([entradaIsi], calendario));
  const r = leerBackup(crearBackup(usuarioVacio('utn-xyz-2001', 'utn-frvm-2026-27', 2024)), cat);
  assert.ok(!r.ok);
  assert.deepEqual(r.errores, ['Este backup es del plan utn-xyz-2001, que Regu todavía no tiene']);
});

test('backup con planId vacío usa el plan por defecto con aviso', () => {
  const cat = catalogoDe(crearRegistro([entradaIsi], calendario));
  const r = leerBackup(crearBackup(usuarioVacio('', 'utn-frvm-2026-27', 2024)), cat);
  assert.ok(r.ok);
  assert.equal(r.avisos.length, 1);
  assert.ok(r.avisos[0]!.includes('no dice de qué plan es'));
  assert.equal(r.datos.perfil.planId, PLAN_POR_DEFECTO);
});

test('backup de un plan registrado no por defecto se valida contra ese plan', () => {
  const cat = catalogoDe(crearRegistro([entradaIsi, entradaOtro], calendario));
  const datos = usuarioVacio('utn-test-2030', 'utn-frvm-2026-27', 2024);
  datos.materias.push({ materiaId: 'no-existe', cursadas: [], finales: [] });
  const r = leerBackup(crearBackup(datos), cat);
  assert.ok(r.ok);
  assert.equal(r.datos.perfil.planId, 'utn-test-2030');
  assert.deepEqual(r.avisos, ["Materia 'no-existe' no existe en el plan (se conserva)"]);
  assert.equal(r.avisos.some(a => a.includes('esta app tiene cargado')), false);
});

test('leerBackup con un Plan suelto mantiene el aviso de plan distinto', () => {
  const r = leerBackup(crearBackup(usuarioVacio('utn-test-2030', 'utn-frvm-2026-27', 2024)), planIsi);
  assert.ok(r.ok);
  assert.ok(r.avisos.some(a => a.includes("pero esta app tiene cargado 'utn-frvm-isi-2023'")));
});

const planesDe = (reg: ReturnType<typeof crearRegistro>) => reg.planes;
const entradaOtraCarrera = (id: string, carrera: string, anio: number) => {
  const plan = { ...structuredClone(planIsi), id, anioPlan: anio, carrera: { ...planIsi.carrera, nombre: carrera } };
  return { id, plan } as EntradaPlan;
};

test('A1 importar un backup de otro plan avisa con nombres legibles que cambia la carrera', () => {
  const reg = crearRegistro([entradaIsi, entradaOtraCarrera('utn-elec-2023', 'Ingeniería Electrónica', 2023)], calendario);
  assert.equal(
    avisoCambioDeCarrera(planesDe(reg), 'utn-elec-2023', 'utn-frvm-isi-2023'),
    `Este backup es de Ingeniería Electrónica · Plan 2023 y ahora usás ${planIsi.carrera.nombre} · Plan ${planIsi.anioPlan}: al importarlo cambia tu carrera`,
  );
  assert.equal(avisoCambioDeCarrera(planesDe(reg), 'utn-frvm-isi-2023', 'utn-frvm-isi-2023'), null);
  assert.equal(avisoCambioDeCarrera(planesDe(reg), 'utn-elec-2023', undefined), null);
});

test('R4-001 un plan del perfil registrado pero excluido por datos inválidos da error con sus errores, sin caer a ISI 2023', () => {
  const roto = { ...structuredClone(planIsi), id: 'utn-roto', materias: 'no es una lista' };
  const reg = crearRegistro([entradaIsi, { id: 'utn-roto', plan: roto }], calendario);
  const r = referenciaDe(reg, 'utn-roto');
  assert.ok(!r.ok);
  assert.deepEqual(r.errores, reg.excluidos[0]!.errores);
  const desconocido = referenciaDe(reg, 'utn-nada');
  assert.ok(desconocido.ok);
  assert.equal(desconocido.planId, PLAN_POR_DEFECTO);
  assert.ok(desconocido.avisos.some(a => a.includes("'utn-nada'")));
});

test('R3-004 catálogo sin plan por defecto y backup sin plan es un error, no un import sin validar', () => {
  const roto = { ...structuredClone(planIsi), materias: 7 };
  const cat = catalogoDe(crearRegistro([{ id: PLAN_POR_DEFECTO, plan: roto }, entradaOtro], calendario));
  const r = leerBackup(crearBackup(usuarioVacio('', 'utn-frvm-2026-27', 2024)), cat);
  assert.ok(!r.ok);
  assert.equal(r.errores.length, 1);
  assert.ok(r.errores[0]!.includes('no dice de qué plan es'));
});

test('R3-002 el plan elegido en la bienvenida es el que recibe crearPerfil', () => {
  const reg = crearRegistro([entradaIsi, entradaOtro], calendario);
  assert.equal(planDeBienvenida(planesDe(reg), 'utn-test-2030', PLAN_POR_DEFECTO)?.id, 'utn-test-2030');
  assert.equal(planDeBienvenida(planesDe(reg), 'nada', PLAN_POR_DEFECTO)?.id, PLAN_POR_DEFECTO);
  assert.deepEqual(argumentosPerfil(planesDe(reg), 'utn-test-2030', PLAN_POR_DEFECTO, 'cal', 2024), ['utn-test-2030', 'cal', 2024]);
  assert.deepEqual(argumentosPerfil(planesDe(reg), 'utn-frvm-isi-2023', PLAN_POR_DEFECTO, 'cal', 2024), ['utn-frvm-isi-2023', 'cal', 2024]);
  assert.equal(argumentosPerfil([], 'x', PLAN_POR_DEFECTO, 'cal', 2024), null);
});

test('R3-003 backups sin planId (vacío, null, ausente) cargan y conservan planId vacío sin catálogo', () => {
  for (const valor of ['', null, undefined]) {
    const b = crearBackup(usuarioVacio('x', 'utn-frvm-2026-27', 2024)) as any;
    if (valor === undefined) delete b.datos.perfil.planId; else b.datos.perfil.planId = valor;
    const r = leerBackup(b, planIsi);
    assert.ok(r.ok, String(valor));
    assert.equal(r.datos.perfil.planId, '');
  }
});

test('R3-003 un planId numérico sigue siendo «datos.perfil.planId: debe ser un texto»', () => {
  const b = crearBackup(usuarioVacio('x', 'utn-frvm-2026-27', 2024)) as any;
  b.datos.perfil.planId = 5;
  const r = leerBackup(b, catalogoDe(crearRegistro([entradaIsi], calendario)));
  assert.ok(!r.ok);
  assert.ok(r.errores.includes('datos.perfil.planId: debe ser un texto'), r.errores.join('|'));
});

test('regresión: un backup completo de ISI 2023 da los mismos datos sin plan, con plan y con catálogo, sin avisos', () => {
  const b = crearBackup(datosEjemplo());
  const cat = catalogoDe(crearRegistro([entradaIsi, entradaOtro], calendario));
  const sin = leerBackup(b);
  const conPlan = leerBackup(b, planIsi);
  const con = leerBackup(b, cat);
  assert.ok(sin.ok && conPlan.ok && con.ok);
  assert.deepEqual(con.datos, conPlan.datos);
  assert.deepEqual(con.datos, sin.datos);
  assert.deepEqual(con.avisos, []);
  assert.deepEqual(conPlan.avisos, []);
});

test('regresión: backups de ISI 2008 y Electrónica validan contra su propio plan sin avisos', () => {
  for (const id of ['utn-frvm-isi-2008', 'utn-frvm-electronica-2023']) {
    const plan = json(`datos/planes/${id}.json`);
    const cat = catalogoDe(crearRegistro([entradaIsi, { id, plan }], calendario));
    const r = leerBackup(crearBackup(usuarioVacio(id, 'utn-frvm-2026-27', 2024)), cat);
    assert.ok(r.ok, id);
    assert.equal(r.datos.perfil.planId, id);
    assert.deepEqual(r.avisos, []);
  }
});
