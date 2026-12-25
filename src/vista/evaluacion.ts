// Lo que arma y guarda el formulario de una evaluación, sin DOM.

import type { DatosUsuario, Evaluacion, Id, TipoEvaluacion } from '../motor/tipos.ts';
import * as A from '../datos/acciones.ts';

export const NO_SE_PUDO = 'No se pudo guardar. Revisá los datos.';

/**
 * Guarda la evaluación y, si es de aprobado o desaprobado, también su resultado (o lo borra). Devuelve los mismos datos
 * si algo no se puede guardar.
 */
export function cambioEvaluacion(materiaId: Id, cursadaId: string, ev: Evaluacion): (d: DatosUsuario) => DatosUsuario {
  return d => {
    const con = A.guardarEvaluacion(d, materiaId, cursadaId, ev);
    if (con === d || !ev.conceptual) return con;
    const listo = A.cargarResultado(con, materiaId, cursadaId, ev.id, ev.resultado ?? null);
    return listo === con ? d : listo;
  };
}

/** Las que un recuperatorio puede reemplazar. El que ya existe no cambia cómo se califica. */
export function reemplazables(existentes: Evaluacion[], inicial: Evaluacion | undefined): Evaluacion[] {
  return existentes.filter(e => e.id !== inicial?.id && e.tipo !== 'recuperatorio' && (!inicial || !e.conceptual === !inicial.conceptual));
}

/** Un recuperatorio se califica como la que reemplaza; el resto, como ya estaba. */
export function esConceptual(tipo: TipoEvaluacion, reemplaza: Id, existentes: Evaluacion[], inicial: Evaluacion | undefined): boolean {
  const otra = tipo === 'recuperatorio' && reemplaza ? existentes.find(e => e.id === reemplaza) : undefined;
  return otra ? !!otra.conceptual : !!inicial?.conceptual;
}

/** Las opciones con las que queda: las que el formulario no muestra se conservan. */
export function opcionesFormulario(inicial: Evaluacion | undefined, conceptual: boolean, resultado: Evaluacion['resultado'] | ''): Partial<Evaluacion> {
  const { minimo, frena, opcional } = inicial ?? {};
  return {
    ...(conceptual ? { conceptual: true as const, ...(resultado ? { resultado } : {}) } : minimo === undefined ? {} : { minimo }),
    ...(frena ? { frena } : {}),
    ...(opcional ? { opcional } : {}),
  };
}
