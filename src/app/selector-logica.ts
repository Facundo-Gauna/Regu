// Lógica pura del Selector (0.5, T3 / S3): aplanar opciones con grupos y moverse con el teclado.
// Vive aparte del componente para poder probarla sin navegador.

export interface OpcionSelector { valor: string; etiqueta: string; deshabilitada?: boolean }
export interface GrupoSelector { grupo: string; opciones: OpcionSelector[] }
export type ItemSelector = OpcionSelector | GrupoSelector;

export const esGrupo = (i: ItemSelector): i is GrupoSelector => 'grupo' in i;

/** Las opciones en orden de pantalla (sin los grupos). */
export function aplanar(items: readonly ItemSelector[]): OpcionSelector[] {
  return items.flatMap(i => (esGrupo(i) ? i.opciones : [i]));
}

const habilitada = (o: OpcionSelector | undefined) => !!o && !o.deshabilitada;

/** Índice de la primera opción habilitada, o -1 si no hay. */
export function primeraHabilitada(ops: readonly OpcionSelector[]): number {
  return ops.findIndex(habilitada);
}

/** Índice de la última opción habilitada, o -1 si no hay. */
export function ultimaHabilitada(ops: readonly OpcionSelector[]): number {
  for (let i = ops.length - 1; i >= 0; i--) if (habilitada(ops[i])) return i;
  return -1;
}

/** Mueve el foco `paso` opciones habilitadas (negativo = arriba), sin dar la vuelta: se frena en los extremos. */
export function moverActiva(ops: readonly OpcionSelector[], actual: number, paso: number): number {
  if (primeraHabilitada(ops) < 0) return -1;
  if (actual < 0 || actual >= ops.length) return paso >= 0 ? primeraHabilitada(ops) : ultimaHabilitada(ops);
  const dir = paso < 0 ? -1 : 1;
  let restante = Math.abs(paso);
  let res = actual;
  for (let i = actual + dir; i >= 0 && i < ops.length && restante > 0; i += dir) {
    if (habilitada(ops[i])) { res = i; restante--; }
  }
  return res;
}

const base = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Búsqueda al tipear. Con una sola letra repetida («aaa») rota entre las que empiezan igual;
 * con varias letras distintas busca el prefijo completo desde la opción activa.
 * Devuelve el índice o -1.
 */
export function buscarPorTexto(ops: readonly OpcionSelector[], tipeado: string, actual: number): number {
  const t = base(tipeado);
  if (!t) return -1;
  const repetida = [...t].every(c => c === t[0]);
  const prefijo = repetida ? t[0]! : t;
  const desde = repetida ? actual + 1 : Math.max(actual, 0);
  for (let k = 0; k < ops.length; k++) {
    const i = (desde + k) % ops.length;
    if (habilitada(ops[i]) && base(ops[i]!.etiqueta).startsWith(prefijo)) return i;
  }
  return -1;
}
