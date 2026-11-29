// Mensajes en la app (S9): uno por vez, según el calendario y el uso, con tono según la región de la facultad.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ConsultaCalendario, evaluar, type DatosUsuario, type Fecha } from '../src/motor/index.ts';
import { mensajeDelDia, regionDe, type EntradaMensajes } from '../src/vista/mensajes.ts';
import { aprobada, calendario, cursada, plan, usuario } from './ayuda.ts';

const cal = new ConsultaCalendario(calendario);

/** Alguien cursando Física II en el 2.º cuatrimestre 2026, con Análisis I aprobada en julio. */
const cursando2C = (): DatosUsuario =>
  usuario([aprobada('analisis-matematico-1', '2026-07-22', 8), { materiaId: 'fisica-2', cursadas: [cursada(2026, '2C', 'cursando')], finales: [] }]);
const sinCursar = (): DatosUsuario => usuario([aprobada('analisis-matematico-1', '2026-07-22', 8)]);

function entrada(hoy: Fecha, extra: Partial<EntradaMensajes> = {}, datos: DatosUsuario = sinCursar()): EntradaMensajes {
  return { cal, resumen: evaluar(plan, calendario, datos, hoy), datos, hoy, region: 'cordoba', ...extra };
}
const id = (hoy: Fecha, extra: Partial<EntradaMensajes> = {}, datos?: DatosUsuario) => mensajeDelDia(entrada(hoy, extra, datos))?.id ?? null;

test('día común (15/10/2026, a mitad del 2.º cuatrimestre): no hay mensaje', () => {
  assert.equal(id('2026-10-15', {}, cursando2C()), null);
  assert.equal(id('2026-10-15'), null);
});

test('inscripción a finales abierta: mensaje del turno, con el cierre y para ir a Finales', () => {
  const m = mensajeDelDia(entrada('2026-07-14'))!;
  assert.equal(m.id, 'insc-final-2026-07-a');
  assert.match(m.texto, /22\/07/);
  assert.equal(m.accion?.destino, 'finales');
  // Mesas móviles: mismo disparador, otro período
  assert.equal(id('2026-04-28'), 'insc-final-2026-05-moviles');
});

test('inscripción a cursado abierta: mensaje del cuatrimestre que viene', () => {
  const m = mensajeDelDia(entrada('2026-03-18'))!;
  assert.equal(m.id, 'insc-cursado-2026-1c');
  assert.equal(m.accion?.destino, 'habilitadas');
});

test('arranque de cuatrimestre: las dos primeras semanas (si ya descartó la inscripción a cursado)', () => {
  const m = mensajeDelDia(entrada('2026-08-12', { descartados: ['insc-cursado-2026-2c'] }))!;
  assert.equal(m.id, 'arranque-2026-2c');
  assert.equal(id('2026-08-24', { descartados: ['insc-cursado-2026-2c'] }), null, 'pasadas las dos semanas ya no aparece');
});

test('fin de cuatrimestre: «¿cómo va la cursada?» solo si cursa algo y antes de que aparezca «¿Cómo te fue?»', () => {
  const m = mensajeDelDia(entrada('2026-11-16', {}, cursando2C()))!;
  assert.equal(m.id, 'fin-cuatri-2026-2c');
  assert.match(m.titulo, /cómo va la cursada/i);
  assert.equal(m.accion?.destino, 'cargar');
  assert.equal(id('2026-11-16'), null, 'sin cursadas no se pregunta');
  // El 27/11 termina el cuatrimestre: Inicio ya pregunta «¿Cómo te fue?» en la tarjeta, no se duplica
  assert.equal(id('2026-11-27', {}, cursando2C()), null);
});

test('fin de año: balance en diciembre, con las materias aprobadas en el año', () => {
  const m = mensajeDelDia(entrada('2026-12-20'))!;
  assert.equal(m.id, 'balance-2026');
  assert.match(m.texto, /1 materia\b/);
  assert.equal(m.accion?.destino, 'progreso');
  assert.equal(id('2026-11-30'), null, 'en noviembre todavía no');
});

test('volver tras 14 días o más sin abrir la app (se mide con la fecha real)', () => {
  const m = mensajeDelDia(entrada('2026-10-15', { visitaAnterior: '2026-09-30', hoyReal: '2026-10-15' }))!;
  assert.equal(m.id, 'volviste-2026-09-30');
  assert.match(m.texto, /15 días/);
  assert.equal(id('2026-10-15', { visitaAnterior: '2026-10-02', hoyReal: '2026-10-15' }), null, '13 días no alcanza');
  assert.equal(id('2026-10-15', { visitaAnterior: undefined, hoyReal: '2026-10-15' }), null, 'la primera visita no es una vuelta');
});

test('un mensaje descartado no vuelve; la próxima vez tiene otro id', () => {
  assert.equal(id('2026-07-14', { descartados: ['insc-final-2026-07-a'] }), null);
  assert.equal(id('2026-07-28', { descartados: ['insc-final-2026-07-a'] }), 'insc-final-2026-08-a');
  assert.equal(id('2026-12-28', { descartados: ['balance-2026'] }), null);
  assert.equal(id('2027-12-05', { descartados: ['balance-2026'] }), 'balance-2027');
});

test('uno por vez: con varios disparadores manda el más urgente', () => {
  // 10/12/2026: inscripción a finales abierta y diciembre a la vez
  assert.equal(id('2026-12-10'), 'insc-final-2026-12-a');
  assert.equal(id('2026-12-10', { descartados: ['insc-final-2026-12-a'] }), 'balance-2026');
});

test('región: sale de la facultad del plan; por defecto, rioplatense neutro', () => {
  assert.equal(regionDe(plan.institucion.facultad), 'cordoba');
  assert.equal(regionDe('Facultad Regional Córdoba'), 'cordoba');
  assert.equal(regionDe('Facultad Regional Buenos Aires'), 'rioplatense');
  assert.equal(regionDe(''), 'rioplatense');
  assert.equal(regionDe(undefined), 'rioplatense');
  const cordobes = mensajeDelDia(entrada('2026-07-14'))!;
  const neutro = mensajeDelDia(entrada('2026-07-14', { region: 'rioplatense' }))!;
  assert.equal(cordobes.id, neutro.id);
  assert.notEqual(cordobes.texto, neutro.texto);
});

test('textos cortos, con voseo y sin groserías', () => {
  const casos: [Fecha, Partial<EntradaMensajes>, DatosUsuario?][] = [
    ['2026-07-14', {}], ['2026-03-18', {}], ['2026-08-12', { descartados: ['insc-cursado-2026-2c'] }],
    ['2026-11-16', {}, cursando2C()], ['2026-12-20', {}], ['2026-10-15', { visitaAnterior: '2026-09-30', hoyReal: '2026-10-15' }],
  ];
  for (const region of ['cordoba', 'rioplatense'] as const) {
    for (const [hoy, extra, datos] of casos) {
      const m = mensajeDelDia(entrada(hoy, { ...extra, region }, datos));
      assert.ok(m, `${hoy} ${region}`);
      assert.ok(m.titulo.length <= 60 && m.texto.length <= 140, `${m.id} (${region}) es largo: ${m.titulo} / ${m.texto}`);
      assert.doesNotMatch(`${m.titulo} ${m.texto}`, /culiao|boludo|pelotudo|carajo|mierda|\bpedo\b/i);
    }
  }
});

test('no repite lo que «Lo próximo» ya dice: la inscripción abierta no sale dos veces', () => {
  assert.equal(id('2026-07-14', { yaEnPantalla: ['insc-final'] }), null);
  // Lo demás se sigue mostrando
  assert.equal(id('2026-07-14', { yaEnPantalla: ['insc-cursado'] }), 'insc-final-2026-07-a');
});
