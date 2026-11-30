// El recorrido de la primera vez, sobre la app real: cada paso lleva a una pantalla y resalta algo que existe aun sin datos.
// Pocas palabras: el resto de la ayuda aparece solo si se pide (botón «?»). No hay que tocar nada para avanzar.

import { enlaces } from './rutas.ts';

export interface PasoRecorrido {
  /** Hash de la pantalla del paso. */
  ruta: string;
  /** Qué resaltar. Si hay varios que coinciden, el primero visible (el botón de ayuda cambia de lugar en pantallas anchas). */
  selector: string;
  titulo: string;
  /** Una línea. */
  texto: string;
}

/** Los pasos, en orden. `materiaId` es la materia que se usa de ejemplo (la primera del plan). */
export function pasosRecorrido(materiaId: string): PasoRecorrido[] {
  return [
    { ruta: enlaces.inicio(), selector: '.contenido .seccion', titulo: 'Lo de ahora, primero', texto: 'Inicio muestra lo que estás cursando con tus notas y los finales que podés rendir.' },
    { ruta: enlaces.plan(), selector: '.mapa-marco', titulo: 'Tu plan, en un mapa', texto: 'Tocá una materia para marcar cómo estás: Cursando, Regular, Libre o Aprobada.' },
    { ruta: enlaces.materia(materiaId), selector: 'nav.pestanias', titulo: 'Cada materia, por partes', texto: 'Estado, Notas, Correlativas e Historial: todo lo de una materia en pestañas.' },
    { ruta: enlaces.finales(), selector: '.mes', titulo: 'Finales en el calendario', texto: 'Los días de examen aparecen marcados. Tocá un día para ver qué podés rendir.' },
    { ruta: enlaces.calendario(), selector: '.segmentado:has(input[name="vista-calendario"])', titulo: 'El año académico', texto: 'Cursado, turnos e inscripciones, como lista o como calendario.' },
    { ruta: enlaces.inicio(), selector: '.cabecera .ayuda-boton, .nav .nav__ayuda', titulo: '¿Dudas? Tocá «?»', texto: 'Cada pantalla tiene su ayuda. Este recorrido se vuelve a ver desde Más.' },
  ];
}

export const TOTAL_PASOS = pasosRecorrido('').length;

const MARGEN = 12;

/**
 * Dónde va la tarjeta (su borde de arriba, en px de la ventana) para no tapar lo resaltado: debajo si entra, si no
 * arriba, y si no entra en ningún lado (o no hay nada resaltado), abajo de la pantalla.
 */
export function ubicarTarjeta(resaltado: { top: number; bottom: number } | null, alto: number, altoVentana: number): number {
  const abajo = Math.max(MARGEN, altoVentana - MARGEN - alto);
  if (!resaltado) return abajo;
  if (resaltado.bottom + MARGEN + alto <= altoVentana - MARGEN) return Math.max(MARGEN, resaltado.bottom + MARGEN);
  if (resaltado.top - MARGEN - alto >= MARGEN) return resaltado.top - MARGEN - alto;
  return abajo;
}
