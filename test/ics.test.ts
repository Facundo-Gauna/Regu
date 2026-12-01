import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generarIcs, nombreIcs } from '../src/vista/ics.ts';
import { construirAgenda, type ItemAgenda } from '../src/vista/agenda.ts';
import { ConsultaCalendario } from '../src/motor/calendario.ts';
import { calendario } from './ayuda.ts';

const ahora = new Date(Date.UTC(2026, 10, 29, 12, 5, 9));
const item = (x: Partial<ItemAgenda> = {}): ItemAgenda => ({ clave: 'examen-dic', tipo: 'turno', titulo: 'Turno de finales', desde: '2026-12-01', hasta: '2026-12-18', ...x });

/** Despliega las líneas plegadas (RFC 5545 §3.1) y devuelve las líneas lógicas. */
const lineas = (ics: string) => ics.replace(/\r\n /g, '').split('\r\n');
const eventos = (ics: string) => ics.split('BEGIN:VEVENT').slice(1).map(e => lineas(e.slice(0, e.indexOf('END:VEVENT'))).filter(Boolean));
const prop = (ev: string[] | undefined, nombre: string) => (ev ?? []).find(l => l.startsWith(`${nombre}:`) || l.startsWith(`${nombre};`));

test('ics: CRLF como fin de línea, sin LF sueltos, y termina en CRLF', () => {
  const ics = generarIcs([item(), item({ clave: 'otro', detalle: 'línea 1\nlínea 2' })], ahora);
  assert.ok(ics.endsWith('\r\n'));
  assert.equal(ics.replace(/\r\n/g, '').includes('\n'), false);
  assert.equal(ics.includes('\r\r'), false);
  const l = lineas(ics);
  assert.equal(l[0], 'BEGIN:VCALENDAR');
  assert.equal(l.at(-2), 'END:VCALENDAR');
  assert.ok(l.includes('VERSION:2.0'));
  assert.ok(l.some(x => x.startsWith('PRODID:')));
});

test('ics: líneas plegadas a 75 bytes (UTF-8) sin cortar caracteres', () => {
  const titulo = 'Inscripción a cursado — ñandú ü '.repeat(8);
  const ics = generarIcs([item({ titulo, detalle: 'á'.repeat(200) })], ahora);
  for (const l of ics.split('\r\n')) {
    assert.ok(Buffer.byteLength(l, 'utf8') <= 75, `línea de ${Buffer.byteLength(l, 'utf8')} bytes: ${l}`);
    assert.equal(l.includes('\uFFFD'), false);
  }
  // Las continuaciones empiezan con un espacio y al desplegar vuelve el texto original
  assert.ok(ics.includes('\r\n '));
  const [ev] = eventos(ics);
  assert.equal(prop(ev, 'SUMMARY'), `SUMMARY:${titulo}`);
  assert.equal(prop(ev, 'DESCRIPTION'), `DESCRIPTION:${'á'.repeat(200)}`);
  // Cada línea física, decodificada sola, es UTF-8 válido (no parte un carácter de 2 bytes)
  for (const l of ics.split('\r\n')) assert.equal(Buffer.from(Buffer.from(l, 'utf8').toString('utf8'), 'utf8').length, Buffer.byteLength(l));
});

test('ics: escapa coma, punto y coma, barra invertida y saltos de línea', () => {
  const ics = generarIcs([item({ titulo: 'Finales, mesa; a\\b', detalle: 'uno\ndos\r\ntres' })], ahora);
  const [ev] = eventos(ics);
  assert.equal(prop(ev, 'SUMMARY'), 'SUMMARY:Finales\\, mesa\\; a\\\\b');
  assert.equal(prop(ev, 'DESCRIPTION'), 'DESCRIPTION:uno\\ndos\\ntres');
});

test('ics: eventos de día completo con VALUE=DATE y DTEND exclusivo', () => {
  const ics = generarIcs([item(), item({ clave: 'un-dia', desde: '2026-12-31', hasta: '2026-12-31' })], ahora);
  const [a, b] = eventos(ics);
  assert.equal(prop(a, 'DTSTART'), 'DTSTART;VALUE=DATE:20261201');
  assert.equal(prop(a, 'DTEND'), 'DTEND;VALUE=DATE:20261219');
  // Un solo día, cruzando el año
  assert.equal(prop(b, 'DTSTART'), 'DTSTART;VALUE=DATE:20261231');
  assert.equal(prop(b, 'DTEND'), 'DTEND;VALUE=DATE:20270101');
});

test('ics: UID estable desde la clave, DTSTAMP en UTC', () => {
  const uno = eventos(generarIcs([item()], ahora))[0];
  const otro = eventos(generarIcs([item({ titulo: 'Otro título' })], new Date(Date.UTC(2027, 0, 1))))[0];
  assert.equal(prop(uno, 'UID'), 'UID:examen-dic@regu');
  assert.equal(prop(otro, 'UID'), prop(uno, 'UID'));
  assert.equal(prop(uno, 'DTSTAMP'), 'DTSTAMP:20261129T120509Z');
});

test('ics: los estimados quedan marcados en el título; los demás no', () => {
  const ics = generarIcs([item({ clave: 'e', titulo: 'Inscripción a cursado 1C 2027', estimado: true }), item({ clave: 'f' })], ahora);
  const [e, f] = eventos(ics);
  assert.equal(prop(e, 'SUMMARY'), 'SUMMARY:Inscripción a cursado 1C 2027 (estimado)');
  assert.equal(prop(f, 'SUMMARY'), 'SUMMARY:Turno de finales');
  assert.equal(prop(f, 'DESCRIPTION'), undefined);
});

test('ics: desde construirAgenda, un evento por ítem con UID único', () => {
  const cal = new ConsultaCalendario(calendario);
  const items = construirAgenda(cal, '2026-03-01', '2027-04-30');
  assert.ok(items.length > 0);
  const ics = generarIcs(items, ahora);
  const evs = eventos(ics);
  assert.equal(evs.length, items.length);
  const uids = evs.map(e => prop(e, 'UID'));
  assert.equal(new Set(uids).size, items.length);
  assert.ok(items.some(i => i.estimado) ? evs.some(e => prop(e, 'SUMMARY')!.endsWith('(estimado)')) : true);
});

test('ics: nombre del archivo indicativo, con la fecha local', () => {
  assert.equal(nombreIcs(new Date(2026, 10, 29, 23, 59)), 'regu-calendario_2026-11-29.ics');
  assert.equal(nombreIcs(new Date(2027, 0, 2)), 'regu-calendario_2027-01-02.ics');
});
