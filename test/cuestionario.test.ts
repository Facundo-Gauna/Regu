import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import {
  DUDAS, NO_SE, armarEnvioDatos, nombreCorto, preguntasPendientes, siguienteRonda, situacionDe, textoDeDatos, type Situacion,
} from '../src/vista/cuestionario.ts';
import { TIPOS } from '../src/vista/feedback.ts';
import type { Plan } from '../src/motor/tipos.ts';

const carpeta = new URL('../datos/planes/', import.meta.url);
const planes: Plan[] = readdirSync(carpeta).map(a => JSON.parse(readFileSync(new URL(a, carpeta), 'utf8')) as Plan);
const plan = (id: string) => planes.find(p => p.id === `utn-frvm-${id}`)!;
const nada = (): Situacion => undefined;
const SIN = new Set<string>();
const sujetos = (p: Plan) => [...p.materias, ...p.electivas, ...p.requisitos, ...p.paquetesElectivas];

test('los siete planes dan preguntas válidas: ids únicos y estables, sin horarios ni texto crudo del plan', () => {
  assert.equal(planes.length, 7);
  for (const p of planes) {
    const preguntas = preguntasPendientes(p, nada, SIN);
    assert.ok(preguntas.length > 0, p.id);
    assert.equal(new Set(preguntas.map(q => q.id)).size, preguntas.length, p.id);
    const crudos = sujetos(p).flatMap(x => x.verificar ?? []);
    for (const q of preguntas) {
      assert.equal(q.id, `${p.id}/${q.sujetoId}/${q.tipo}`);
      const sujeto = sujetos(p).find(x => x.id === q.sujetoId);
      assert.ok(sujeto, q.id);
      assert.ok(q.texto.includes('?'), q.texto);
      assert.doesNotMatch(q.texto, /horario|qué día|a qué hora|undefined|null/i);
      assert.ok(!crudos.some(v => q.texto.includes(v)), q.texto);
      assert.ok(q.opciones.length >= 1 && q.opciones.every(o => o.texto !== NO_SE), q.id);
    }
    assert.deepEqual(preguntasPendientes(p, nada, SIN), preguntas, 'determinista');
  }
});

test('cuatrimestre: exactamente las materias sin régimen o con régimen inferido', () => {
  for (const p of planes) {
    const esperadas = [...p.materias, ...p.electivas].filter(x => x.regimen === null || x.regimenOrigen === 'inferido').map(x => x.id).sort();
    const hay = preguntasPendientes(p, nada, SIN).filter(q => q.tipo === 'cuatrimestre').map(q => q.sujetoId).sort();
    assert.deepEqual(hay, esperadas, p.id);
  }
  const q = preguntasPendientes(plan('mecanica-2023'), nada, SIN).find(x => x.sujetoId === 'economia')!;
  assert.deepEqual(q.opciones.map(o => o.texto), ['1.er cuatrimestre', '2.º cuatrimestre', 'Es anual']);
  assert.ok(q.texto.includes('Economía'));
});

test('paquetes sin horas y sin electivas cargadas, y horas de PPS', () => {
  const tipos = (id: string, sujeto: string) => preguntasPendientes(plan(id), nada, SIN).filter(q => q.sujetoId === sujeto).map(q => q.tipo).sort();
  assert.deepEqual(tipos('mecanica-2023', 'electivas-nivel-4'), ['horas', 'oferta']);
  assert.deepEqual(tipos('isi-2023', 'electivas-nivel-4'), ['horas']);
  assert.deepEqual(tipos('mecanica-2023', 'practica-profesional-supervisada'), ['horas']);
  assert.deepEqual(tipos('electronica-2023', 'practica-profesional-supervisada'), ['correlativas']);
});

test('Proyecto Final: donde la duda son las electivas, se pregunta por las electivas', () => {
  for (const id of ['mecanica-2023', 'quimica-2023', 'electronica-2023']) {
    const q = preguntasPendientes(plan(id), nada, SIN).find(x => x.id === `utn-frvm-${id}/proyecto-final/rendir`)!;
    assert.match(q.texto, /electivas/, id);
    assert.deepEqual(q.opciones.map(o => o.texto), ['Sí, también las electivas', 'No, las electivas no'], id);
  }
});

test('cada duda curada existe en su plan', () => {
  assert.ok(DUDAS.length > 0);
  for (const d of DUDAS) {
    const p = planes.find(x => x.id === d.plan);
    assert.ok(p, d.plan);
    assert.ok(sujetos(p).some(x => x.id === d.sujeto && (x.verificar?.length ?? 0) > 0), `${d.plan} ${d.sujeto} (sin duda marcada en el plan)`);
    assert.ok(preguntasPendientes(p, nada, SIN).some(q => q.id === `${d.plan}/${d.sujeto}/${d.tipo}`), `${d.plan} ${d.sujeto}`);
  }
});

test('primero lo cursado, después lo que se cursa, después lo de la carrera y al final el resto', () => {
  const p = plan('mecanica-2023');
  const situacion = (id: string): Situacion => (id === 'mantenimiento' ? 'cursada' : id === 'legislacion' ? 'cursando' : undefined);
  const orden = preguntasPendientes(p, situacion, SIN).map(q => q.sujetoId);
  assert.equal(orden[0], 'mantenimiento');
  assert.equal(orden[1], 'legislacion');
  const ultimoDeCarrera = Math.max(orden.lastIndexOf('electivas-nivel-5'), orden.lastIndexOf('practica-profesional-supervisada'));
  assert.ok(ultimoDeCarrera < orden.indexOf('economia'));
  assert.equal(situacionDe('aprobada'), 'cursada');
  assert.equal(situacionDe('regular'), 'cursada');
  assert.equal(situacionDe('cursando'), 'cursando');
  assert.equal(situacionDe('recursar'), undefined);
  assert.equal(situacionDe(undefined), undefined);
});

test('lo que no cursó va por año: a quien recién empieza no le tocan primero las electivas de 5.º', () => {
  const p = plan('mecanica-2023');
  const nivelDe = (id: string) => [...p.materias, ...p.paquetesElectivas].find(x => x.id === id)?.nivel ?? 5;
  const deCero = siguienteRonda(preguntasPendientes(p, nada, SIN)).map(q => nivelDe(q.sujetoId));
  assert.ok(deCero.every(n => n < 5), deCero.join());
  // Con una de 5.º cursada, lo de toda la carrera va antes que las materias que no cursó
  const avanzado = preguntasPendientes(p, id => (id === 'mantenimiento' ? 'cursada' : undefined), SIN).map(q => q.sujetoId);
  assert.ok(avanzado.lastIndexOf('electivas-nivel-5') < avanzado.indexOf('economia'));
});

test('las contestadas no vuelven', () => {
  const p = plan('civil-2023');
  const [primera, ...resto] = preguntasPendientes(p, nada, SIN);
  assert.deepEqual(preguntasPendientes(p, nada, new Set([primera!.id])), resto);
  assert.deepEqual(preguntasPendientes(p, nada, new Set(preguntasPendientes(p, nada, SIN).map(q => q.id))), []);
});

test('rondas de hasta 3, mezclando tipos cuando hay alternativa, hasta agotar', () => {
  for (const p of planes) {
    const hechas = new Set<string>();
    for (;;) {
      const pendientes = preguntasPendientes(p, nada, hechas);
      const ronda = siguienteRonda(pendientes);
      if (!pendientes.length) { assert.deepEqual(ronda, []); break; }
      assert.equal(ronda.length, Math.min(3, pendientes.length), p.id);
      if (ronda.length === 3 && new Set(pendientes.map(q => q.tipo)).size > 1) assert.ok(new Set(ronda.map(q => q.tipo)).size > 1, p.id);
      for (const q of ronda) hechas.add(q.id);
    }
    assert.equal(hechas.size, preguntasPendientes(p, nada, SIN).length, p.id);
  }
});

const mecanica = plan('mecanica-2023');
const ronda = siguienteRonda(preguntasPendientes(mecanica, nada, SIN));

test('el envío lleva solo las respuestas, la carrera y el plan', () => {
  const [a, b, c] = ronda;
  const escribir = a!.opciones.find(o => o.pideDetalle)!.texto;
  const r = armarEnvioDatos(mecanica, ronda, {
    [a!.id]: { opcion: escribir, detalle: '  algo  ' },
    [b!.id]: { opcion: NO_SE, detalle: 'no va' },
    [c!.id]: {},
  });
  assert.deepEqual(r.envio, {
    tipo: 'dato', carrera: 'Ingeniería Mecánica', plan: '2023',
    respuestas: [{ id: a!.id, pregunta: a!.texto, respuesta: escribir, detalle: 'algo' }],
    sitio_web: '',
  });
  assert.deepEqual(r.contestadas, [a!.id, b!.id]);
  assert.equal(r.falta, undefined);
  const texto = textoDeDatos(r.envio!);
  for (const parte of ['Datos de una carrera', 'Ingeniería Mecánica', a!.texto, 'algo']) assert.ok(texto.includes(parte), parte);
});

test('todo «No sé»: no hay envío; nada tocado: nada contestado', () => {
  const todoNoSe = Object.fromEntries(ronda.map(q => [q.id, { opcion: NO_SE }]));
  const r = armarEnvioDatos(mecanica, ronda, todoNoSe);
  assert.equal(r.envio, null);
  assert.deepEqual(r.contestadas, ronda.map(q => q.id));
  assert.deepEqual(armarEnvioDatos(mecanica, ronda, {}), { envio: null, contestadas: [] });
});

test('una opción que pide escribir, sin texto, se avisa; con otra opción el texto escrito antes no viaja', () => {
  const q = preguntasPendientes(mecanica, nada, SIN).find(x => x.opciones.some(o => o.pideDetalle))!;
  const opcion = q.opciones.find(o => o.pideDetalle)!.texto;
  assert.equal(armarEnvioDatos(mecanica, [q], { [q.id]: { opcion, detalle: '  ' } }).falta, q.id);
  const sinTexto = ronda.find(x => x.opciones.some(o => !o.pideDetalle))!;
  const r = armarEnvioDatos(mecanica, [sinTexto], { [sinTexto.id]: { opcion: sinTexto.opciones.find(o => !o.pideDetalle)!.texto, detalle: 'quedó de antes' } });
  assert.equal(r.envio?.respuestas[0]?.detalle, undefined);
  assert.equal(r.falta, undefined);
});

test('nombre corto de la carrera, y «dato» no es un tipo que se elija en Contanos', () => {
  assert.equal(nombreCorto('Ingeniería Mecánica'), 'Mecánica');
  assert.equal(nombreCorto('Ingeniería en Sistemas de Información'), 'Sistemas de Información');
  assert.ok(!TIPOS.some(t => (t.clave as string) === 'dato'));
});
