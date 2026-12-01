// Descarga del calendario en .ics (en el celular, el sistema ofrece abrirlo con la app de calendario).

import type { ConsultaCalendario, Fecha } from '../motor/index.ts';
import { construirAgenda } from '../vista/agenda.ts';
import { generarIcs, nombreIcs } from '../vista/ics.ts';

/** Baja el .ics con los eventos de [desde, hasta]. Devuelve el nombre del archivo. */
export function descargarIcs(cal: ConsultaCalendario, desde: Fecha, hasta: Fecha, ahora: Date = new Date()): string {
  const nombre = nombreIcs(ahora);
  const url = URL.createObjectURL(new Blob([generarIcs(construirAgenda(cal, desde, hasta), ahora)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return nombre;
}
