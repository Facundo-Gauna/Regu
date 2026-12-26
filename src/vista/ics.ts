// Exporta la agenda a iCalendar (RFC 5545) para importarla en Google Calendar u otra app de calendario.

import { sumarDias } from '../motor/fechas.ts';
import type { ItemAgenda } from './agenda.ts';

const CRLF = '\r\n';
const MAX_OCTETOS = 75;
const codificador = new TextEncoder();

/** Escapa un valor TEXT (RFC 5545 §3.3.11): barra invertida, punto y coma, coma y saltos de línea. */
function escapar(texto: string): string {
  return texto.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
}

/** Pliega una línea a 75 octetos (RFC 5545 §3.1) sin partir caracteres UTF-8. */
function plegar(linea: string): string {
  const partes: string[] = [];
  let actual = '';
  let octetos = 0;
  for (const c of linea) {
    const n = codificador.encode(c).length;
    // La primera línea tiene 75 octetos; las siguientes, 74 más el espacio inicial
    const limite = partes.length === 0 ? MAX_OCTETOS : MAX_OCTETOS - 1;
    if (octetos + n > limite) {
      partes.push(actual);
      actual = '';
      octetos = 0;
    }
    actual += c;
    octetos += n;
  }
  partes.push(actual);
  return partes.join(`${CRLF} `);
}

const fechaIcs = (f: string) => f.replace(/-/g, '');
const dos = (n: number) => String(n).padStart(2, '0');

function sello(ahora: Date): string {
  return `${ahora.getUTCFullYear()}${dos(ahora.getUTCMonth() + 1)}${dos(ahora.getUTCDate())}T${dos(ahora.getUTCHours())}${dos(ahora.getUTCMinutes())}${dos(ahora.getUTCSeconds())}Z`;
}

function evento(i: ItemAgenda, dtstamp: string): string[] {
  return [
    'BEGIN:VEVENT',
    `UID:${escapar(`${i.clave}@regu`)}`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART;VALUE=DATE:${fechaIcs(i.desde)}`,
    // DTEND de un evento de día completo es exclusivo: el día siguiente al último
    `DTEND;VALUE=DATE:${fechaIcs(sumarDias(i.hasta, 1))}`,
    `SUMMARY:${escapar(i.estimado ? `${i.titulo} (estimado)` : i.titulo)}`,
    ...(i.detalle ? [`DESCRIPTION:${escapar(i.detalle)}`] : []),
    'TRANSP:TRANSPARENT',
    // Solo en parciales y entregas: un aviso a las 18 del día anterior (6 h antes de que empiece el día)
    ...(i.tipo === 'evaluacion' ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapar(i.titulo)}`, 'TRIGGER:-PT6H', 'END:VALARM'] : []),
    'END:VEVENT',
  ];
}

/** Arma el archivo .ics con un evento de día completo por ítem de la agenda. */
export function generarIcs(items: ItemAgenda[], ahora: Date): string {
  const dtstamp = sello(ahora);
  const lineas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Regu//Calendario academico UTN FRVM//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Regu',
    ...items.flatMap(i => evento(i, dtstamp)),
    'END:VCALENDAR',
  ];
  return lineas.map(plegar).join(CRLF) + CRLF;
}

/** Nombre del archivo, con la fecha local de hoy: `regu-calendario_2026-11-29.ics`. */
export function nombreIcs(ahora: Date): string {
  return `regu-calendario_${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}.ics`;
}
