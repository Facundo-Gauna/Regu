// Formato de fechas y textos para mostrar. Las fechas son días calendario (AAAA-MM-DD): se formatean en UTC para que
// la zona horaria del dispositivo nunca corra el día.
// Un formato por contexto: «12 dic» en listas y tarjetas (fechaLista, rangoLista; el año solo si no es el actual),
// «lunes 12 de diciembre» en el título de Inicio (fechaLarga) y «12/12/2026» solo en formularios y backup (fechaCorta).

import type { Fecha } from '../motor/index.ts';
import { fechaLista, MESES_CORTOS } from '../motor/fechas.ts';

// Vive en el motor porque sus razones también la usan; acá se reexporta para la vista.
export { fechaLista };

const largo = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const mesAnio = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const aDate = (f: Fecha) => new Date(`${f}T00:00:00Z`);

/** 23/11/2026 */
export function fechaCorta(f: Fecha): string {
  const [a, m, d] = f.split('-');
  return `${d}/${m}/${a}`;
}

/** 23/11 (sin año) */
export function diaMes(f: Fecha): string {
  const [, m, d] = f.split('-');
  return `${d}/${m}`;
}

/** lunes 23 de noviembre */
export function fechaLarga(f: Fecha): string {
  return largo.format(aDate(f)).replace(',', '');
}

export function mesYAnio(f: Fecha): string {
  return mesAnio.format(aDate(f));
}

/** "10/12 – 18/12/2026", o "10/12/2026" si es un solo día. */
export function rango(desde: Fecha, hasta: Fecha): string {
  if (desde === hasta) return fechaCorta(desde);
  const mismoAnio = desde.slice(0, 4) === hasta.slice(0, 4);
  return `${mismoAnio ? diaMes(desde) : fechaCorta(desde)} – ${fechaCorta(hasta)}`;
}

/** Rango para listas y tarjetas: «10 – 18 dic», «28 nov – 4 dic», «20 dic – 8 ene 2027»; un solo día, «10 dic». */
export function rangoLista(desde: Fecha, hasta: Fecha, hoy: Fecha): string {
  if (desde === hasta) return fechaLista(desde, hoy);
  const fin = fechaLista(hasta, hoy);
  if (desde.slice(0, 4) !== hasta.slice(0, 4)) return `${fechaLista(desde, hoy)} – ${fin}`;
  const dia = Number(desde.slice(8, 10));
  const inicio = desde.slice(5, 7) === hasta.slice(5, 7) ? `${dia}` : `${dia} ${MESES_CORTOS[Number(desde.slice(5, 7)) - 1]}`;
  return `${inicio} – ${fin}`;
}

export function diasEntre(a: Fecha, b: Fecha): number {
  return Math.round((aDate(b).getTime() - aDate(a).getTime()) / 86_400_000);
}

/** "hoy", "mañana", "en 5 días", "hace 3 días". */
export function relativo(f: Fecha, hoy: Fecha): string {
  const d = diasEntre(hoy, f);
  if (d === 0) return 'hoy';
  if (d === 1) return 'mañana';
  if (d === -1) return 'ayer';
  return d > 0 ? `en ${d} días` : `hace ${-d} días`;
}

export function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

export function nombreCuatrimestre(c: '1C' | '2C' | 'anual'): string {
  return c === 'anual' ? 'Anual' : c === '1C' ? '1.er cuatrimestre' : '2.º cuatrimestre';
}

const diaYMes = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** «3 de octubre», para decirlo en una frase; con el año solo si no es el actual. */
export function fechaDicha(f: Fecha, hoy: Fecha): string {
  return `${diaYMes.format(aDate(f))}${f.slice(0, 4) === hoy.slice(0, 4) ? '' : ` de ${f.slice(0, 4)}`}`;
}
