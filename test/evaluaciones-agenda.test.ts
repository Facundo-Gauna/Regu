// Parciales y entregas con fecha: qué viene, qué hay que preguntar, calendario, .ics, rutas y «Todavía no».

import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ConsultaCalendario, evaluar } from '../src/motor/index.ts';
import type { Cursada, DatosUsuario, Evaluacion, Fecha } from '../src/motor/tipos.ts';
import * as F from '../src/vista/evaluaciones-agenda.ts';
import { construirAgenda } from '../src/vista/agenda.ts';
import { armarMes } from '../src/vista/mes.ts';
import { generarIcs } from '../src/vista/ics.ts';
import { enlaces, parseRuta } from '../src/vista/rutas.ts';
import { modeloInicio } from '../src/vista/inicio.ts';
import { listarItems } from '../src/vista/materias.ts';
import { borradorDe, editarItem, armar } from '../src/vista/editor-notas.ts';
import { formaDeCursada } from '../src/vista/sistemas.ts';
import { fechaDicha } from '../src/vista/formato.ts';
import { crearBackup, leerBackup } from '../src/datos/backup.ts';
import { calendario, cursada, plan, usuario } from './ayuda.ts';

const HOY: Fecha = '2026-05-10';
const cal = new ConsultaCalendario(calendario);
const ahora = new Date(Date.UTC(2026, 4, 10, 12));
const ev = (id: string, fecha: Fecha | undefined, extra: Partial<Evaluacion> = {}): Evaluacion => ({ id, nombre: id, tipo: 'parcial', nota: null, ...(fecha ? { fecha } : {}), ...extra });
const cursando = (evaluaciones: Evaluacion[]): Cursada => ({ ...cursada(2026, '1C', 'cursando'), evaluaciones });
const conEv = (evaluaciones: Evaluacion[], materiaId = 'fisica-1') => usuario([{ materiaId, cursadas: [cursando(evaluaciones)], finales: [] }]);
const items = (d: DatosUsuario, hoy = HOY) => listarItems(evaluar(plan, calendario, d, hoy), plan);
const ids = (l: F.EvaluacionFechada[]) => l.map(x => x.evaluacion.id);
const agenda = (d: DatosUsuario, hoy = HOY) => F.evaluacionesAgenda(items(d, hoy), hoy);
const fechadas = (d: DatosUsuario, hoy = HOY) => F.itemsDeAgenda(F.evaluacionesConFecha(items(d, hoy)), items(d, hoy), hoy);

test('próximas: sin cargar, de hoy en adelante y ordenadas; hoy cuenta como próxima', () => {
  const r = agenda(conEv([ev('despues', '2026-06-01'), ev('hoy', HOY), ev('ayer', '2026-05-09'), ev('sin-fecha', undefined), ev('cargada', '2026-06-02', { nota: 8 })]));
  assert.deepEqual(ids(r.proximas), ['hoy', 'despues']);
  assert.deepEqual(ids(r.pasadas), ['ayer']);
  assert.equal(r.proximas[0]!.materiaId, 'fisica-1');
  assert.equal(r.proximas[0]!.cursadaId, '2026-1C');
  assert.equal(r.proximas[0]!.materia, 'Física I');
});

test('una de aprobado o desaprobado con resultado está cargada', () => {
  const r = agenda(conEv([ev('a', '2026-05-01', { conceptual: true, resultado: 'aprobado' }), ev('b', '2026-05-01', { conceptual: true })]));
  assert.deepEqual(ids(r.pasadas), ['b']);
});

test('no entran las reemplazadas por un recuperatorio cargado; sin cargar, las dos', () => {
  const recu = (nota: number | null) => ev('recu', '2026-06-01', { tipo: 'recuperatorio', reemplazaA: 'p1', nota });
  assert.deepEqual(ids(agenda(conEv([ev('p1', '2026-05-01'), recu(7)])).pasadas), []);
  const r = agenda(conEv([ev('p1', '2026-05-01'), recu(null)]));
  assert.deepEqual([ids(r.pasadas), ids(r.proximas)], [['p1'], ['recu']]);
});

test('una opcional se ve en próximas, pero no se le pide la nota', () => {
  const r = agenda(conEv([ev('antes', '2026-05-01', { opcional: true }), ev('viene', '2026-06-01', { opcional: true })]));
  assert.deepEqual([ids(r.proximas), ids(r.pasadas)], [['viene'], []]);
});

test('solo las cursadas en curso: ni las cerradas ni la anterior de una materia recursada', () => {
  const d = usuario([
    { materiaId: 'fisica-1', cursadas: [{ ...cursada(2025, '1C', 'libre'), evaluaciones: [ev('vieja', '2025-05-01')] }, cursando([ev('nueva', '2026-05-01')])], finales: [] },
    { materiaId: 'ingles-1', cursadas: [{ ...cursada(2025, '1C', 'regular'), evaluaciones: [ev('cerrada', '2026-06-01')] }], finales: [] },
  ]);
  const r = agenda(d);
  assert.deepEqual([ids(r.proximas), ids(r.pasadas)], [[], ['nueva']]);
});

const inicio = (d: DatosUsuario, hoy = HOY, calladas?: F.Callada[]) => modeloInicio(evaluar(plan, calendario, d, hoy), d, plan, cal, hoy, calladas);

test('Inicio: se pregunta por las pasadas, y nada si la cursada ya terminó (manda «¿Cómo te fue?»)', () => {
  const d = conEv([ev('p1', '2026-05-01'), ev('p2', '2026-12-10')]);
  assert.deepEqual(ids(inicio(d).preguntas), ['p1']);
  assert.deepEqual(ids(inicio(d).proximas), ['p2']);
  const termino = inicio(d, '2026-11-30');
  assert.equal(termino.porCerrar.length, 1);
  assert.deepEqual(ids(termino.preguntas), []);
  assert.deepEqual(ids(termino.proximas), ['p2']);
});

test('«Todavía no» calla 7 días y después vuelve a preguntar', () => {
  const d = conEv([ev('p1', '2026-05-01'), ev('p2', '2026-05-02')]);
  const calladas = F.callar(undefined, inicio(d).preguntas[0]!.clave, HOY);
  assert.deepEqual(ids(inicio(d, HOY, calladas).preguntas), ['p2']);
  assert.deepEqual(ids(inicio(d, '2026-05-16', calladas).preguntas), ['p2']);
  assert.deepEqual(ids(inicio(d, '2026-05-17', calladas).preguntas), ['p1', 'p2']);
  // Con una fecha simulada anterior al «Todavía no», no vale
  assert.deepEqual(ids(inicio(d, '2026-05-09', calladas).preguntas), ['p1', 'p2']);
});

test('«Todavía no»: se limpian las viejas y lo que no se entiende', () => {
  const previas = [{ clave: 'vieja', fecha: '2026-05-01' }, { clave: 'vigente', fecha: '2026-05-08' }, { clave: 'rota', fecha: 'ayer' }, null, 'x', { clave: 3, fecha: HOY }];
  assert.deepEqual(F.callar(previas, 'nueva', HOY), [{ clave: 'vigente', fecha: '2026-05-08' }, { clave: 'nueva', fecha: HOY }]);
  assert.deepEqual(F.callar('cualquier cosa', 'nueva', HOY), [{ clave: 'nueva', fecha: HOY }]);
  assert.deepEqual(F.callar([{ clave: 'nueva', fecha: '2026-05-08' }], 'nueva', HOY), [{ clave: 'nueva', fecha: HOY }]);
  const lista = agenda(conEv([ev('p1', '2026-05-01')])).pasadas;
  assert.deepEqual(F.sinCalladas(lista, [null, 7], HOY), lista);
});

test('«Todavía no» se guarda en las preferencias y no entra al backup', async () => {
  // En Node no hay document y el store escucha la visibilidad
  (globalThis as Record<string, unknown>)['document'] = { addEventListener() {}, hidden: false };
  const s = await import('../src/app/store.ts');
  await s.iniciar({ ejemplo: false });
  s.crearPerfil(plan.id, calendario.id, 2026);
  s.callarNota('fisica-1/2026-1C/p1', HOY);
  await s.esperarGuardado();
  assert.deepEqual(s.obtenerEstado().prefs.notasCalladas, [{ clave: 'fisica-1/2026-1C/p1', fecha: HOY }]);
  assert.equal(JSON.stringify(crearBackup(s.obtenerEstado().datos!)).includes('Callada'), false);
  const recargada = (await import(`../src/app/store.ts?recarga=${Date.now()}`)) as typeof s;
  await recargada.iniciar({ ejemplo: false });
  assert.deepEqual(recargada.obtenerEstado().prefs.notasCalladas, [{ clave: 'fisica-1/2026-1C/p1', fecha: HOY }]);
});

test('una fecha futura se guarda y se vuelve a leer sin cambiar el formato', () => {
  const b = crearBackup(conEv([ev('p1', '2027-03-01')]));
  assert.equal(b.schemaVersion, 1);
  const r = leerBackup(b);
  assert.ok(r.ok);
  assert.equal(r.datos.materias[0]!.cursadas[0]!.evaluaciones![0]!.fecha, '2027-03-01');
});

test('agenda: un ítem «evaluacion» por fecha, con la nota de las ya tomadas, ordenado con lo demás', () => {
  const d = conEv([ev('p1', '2026-05-04', { nota: 8 }), ev('p2', '2026-06-01'), ev('p3', '2026-05-05')]);
  const todo = construirAgenda(cal, '2026-05-01', '2026-06-30', fechadas(d));
  const e = todo.filter(i => i.tipo === 'evaluacion');
  assert.deepEqual(e.map(i => [i.titulo, i.desde, i.hasta, i.detalle]), [
    ['p1 · Física I', '2026-05-04', '2026-05-04', 'Nota: 8'],
    ['p3 · Física I', '2026-05-05', '2026-05-05', 'Todavía sin nota'],
    ['p2 · Física I', '2026-06-01', '2026-06-01', undefined],
  ]);
  assert.deepEqual(e[0]!.evaluacion, { materiaId: 'fisica-1', cursadaId: '2026-1C', evaluacionId: 'p1' });
  assert.deepEqual(todo, todo.toSorted((a, b) => a.desde.localeCompare(b.desde) || a.hasta.localeCompare(b.hasta)));
  // Sin evaluaciones, la agenda es la de siempre
  assert.deepEqual(todo.filter(i => i.tipo !== 'evaluacion'), construirAgenda(cal, '2026-05-01', '2026-06-30'));
});

test('mes: la evaluación se marca también el fin de semana, y solo en la vista académica', () => {
  const l = fechadas(conEv([ev('p1', '2026-05-16')]));
  const dia = (vista: 'academico' | 'finales') => armarMes(cal, '2026-05', HOY, vista, l).semanas.flat().find(x => x.fecha === '2026-05-16')!;
  assert.ok(dia('academico').marcas.includes('evaluacion'));
  assert.deepEqual(dia('academico').eventos.filter(e => e.tipo === 'evaluacion').map(e => e.titulo), ['p1 · Física I']);
  assert.equal(dia('finales').marcas.includes('evaluacion' as never), false);
});

const vevento = (ics: string) => ics.replace(/\r\n /g, '').split('BEGIN:VEVENT').slice(1).map(x => x.split('END:VEVENT')[0]!);
const linea = (e: string, p: string) => e.split('\r\n').find(l => l.startsWith(p));

test('ics: recordatorio a las 18 del día anterior, solo en evaluaciones', () => {
  const [e] = vevento(generarIcs(fechadas(conEv([ev('p1', '2026-06-01')])), ahora));
  assert.ok(e!.includes('BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:p1 · Física I\r\nTRIGGER:-PT6H\r\nEND:VALARM\r\n'), e);
  const otros = construirAgenda(cal, '2026-05-01', '2026-06-30');
  assert.equal(generarIcs(otros, ahora).includes('VALARM'), false);
});

test('ics: el UID no cambia al cambiar la fecha o el nombre, y es distinto por evaluación', () => {
  const uid = (extra: Partial<Evaluacion>, id = 'p1') => linea(vevento(generarIcs(fechadas(conEv([ev(id, '2026-06-01', extra)])), ahora))[0]!, 'UID');
  assert.equal(uid({}), 'UID:evaluacion-fisica-1-2026-1C-p1@regu');
  assert.equal(uid({ nombre: 'Otro nombre', fecha: '2026-07-01' }), uid({}));
  assert.notEqual(uid({}, 'p2'), uid({}));
});

test('ics: un nombre con coma, punto y coma y saltos de línea queda escapado', () => {
  const [e] = vevento(generarIcs(fechadas(conEv([ev('p1', '2026-06-01', { nombre: 'TP 1, parte a; b\nc' })])), ahora));
  assert.equal(linea(e!, 'SUMMARY'), 'SUMMARY:TP 1\\, parte a\\; b\\nc · Física I');
  assert.equal(linea(e!, 'DESCRIPTION'), 'DESCRIPTION:TP 1\\, parte a\\; b\\nc · Física I');
});

test('rutas: «Cargar» abre una evaluación; los demás enlaces de cargar siguen igual', () => {
  assert.equal(enlaces.cargar('fisica-1', undefined, 'a b&1'), '#/cargar?m=fisica-1&e=a%20b%261');
  assert.deepEqual(parseRuta('#/cargar?m=fisica-1&e=a%20b%261'), { nombre: 'cargar', materiaId: 'fisica-1', evaluacionId: 'a b&1' });
  assert.deepEqual(parseRuta('#/cargar?e=p1'), { nombre: 'cargar' });
  assert.equal(enlaces.cargar('fisica-1', 'teoria'), '#/cargar?m=fisica-1&p=teoria');
  assert.deepEqual(parseRuta('#/cargar?m=fisica-1&p=teoria'), { nombre: 'cargar', materiaId: 'fisica-1', parte: 'teoria' });
});

test('la evaluación pedida: la que existe y está sin cargar; si no, ninguna', () => {
  const c = cursando([ev('p1', HOY), ev('p2', HOY, { nota: 6 })]);
  assert.equal(F.evaluacionPedida(c, 'p1')?.id, 'p1');
  for (const id of ['p2', 'no-existe', undefined]) assert.equal(F.evaluacionPedida(c, id), null);
});

test('editor: «Más opciones» pone, cambia y saca la fecha', () => {
  const c = cursando([ev('p1', undefined)]);
  const guardada = (b: ReturnType<typeof borradorDe>) => {
    const r = armar(b, c, undefined, () => 'x', 'fisica-1');
    assert.ok(r.ok);
    return r.previa.evaluaciones![0]!;
  };
  const con = editarItem(borradorDe(c), 'p1', { fecha: '2027-01-05' });
  assert.equal(guardada(con).fecha, '2027-01-05');
  assert.equal('fecha' in guardada(editarItem(con, 'p1', { fecha: '' })), false);
});

test('copiar cómo se califica nunca copia fechas', () => {
  assert.equal(JSON.stringify(formaDeCursada(cursando([ev('p1', '2026-06-01')]))).includes('fecha'), false);
});

test('fecha dicha con palabras, con el año solo si es otro', () => {
  assert.equal(fechaDicha('2026-10-03', HOY), '3 de octubre');
  assert.equal(fechaDicha('2025-10-03', HOY), '3 de octubre de 2025');
});
