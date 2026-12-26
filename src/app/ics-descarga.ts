// Descarga del calendario en .ics (en el celular, el sistema ofrece abrirlo con la app de calendario).

import type { ConsultaCalendario, Fecha } from '../motor/index.ts';
import { construirAgenda, type ItemAgenda } from '../vista/agenda.ts';
import { generarIcs, nombreIcs } from '../vista/ics.ts';

/** Lo que hay que decir al bajar un parcial o una entrega. */
export const NOTA_ICS_EVALUACIONES = 'Si cambiás la fecha, volvé a agregarlo: según la app, puede quedar repetido. Algunas apps ignoran el recordatorio y usan el suyo.';

/** Baja el .ics con los eventos del calendario de [desde, hasta] y los parciales y entregas. Devuelve el nombre del archivo. */
export function descargarIcs(cal: ConsultaCalendario, desde: Fecha, hasta: Fecha, evaluaciones: ItemAgenda[] = []): string {
  return descargarItems(construirAgenda(cal, desde, hasta, evaluaciones));
}

/** Baja el .ics con esos ítems. Devuelve el nombre del archivo. */
export function descargarItems(items: ItemAgenda[], ahora: Date = new Date()): string {
  const nombre = nombreIcs(ahora);
  const url = URL.createObjectURL(new Blob([generarIcs(items, ahora)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return nombre;
}
