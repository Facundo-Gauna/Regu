// Cuándo festejar una aprobación (0.5, T5 / S4): solo al pasar a «aprobada» con la pantalla ya abierta,
// no al abrirla ni al recargar una materia que ya estaba aprobada.
export function debeCelebrar(previo: string | undefined, actual: string): boolean {
  return previo !== undefined && previo !== 'aprobada' && actual === 'aprobada';
}

/** Cuánto dura el festejo en pantalla (ms); el CSS usa la misma duración. */
export const DURACION_CELEBRACION_MS = 1200;
