// Mapa del plan: materias por nivel y relaciones de correlatividad (qué necesita y qué desbloquea cada una).

import type { Id, Plan, Resumen } from '../motor/index.ts';
import { aItem, type ItemLista } from './materias.ts';

export interface ColumnaNivel {
  nivel: number;
  items: ItemLista[];
}

export function columnasPlan(resumen: Resumen, plan: Plan): ColumnaNivel[] {
  const porId = new Map(resumen.materias.map(m => [m.id, m]));
  const cols: ColumnaNivel[] = [];
  for (let n = 1; n <= plan.niveles; n++) {
    const items = plan.materias.filter(m => m.nivel === n).map(m => aItem(porId.get(m.id)!, plan, resumen.fecha));
    if (items.length) cols.push({ nivel: n, items });
  }
  return cols;
}

export interface Relaciones {
  /** Lo que hace falta para cursar. */
  requiere: { regularizadas: Id[]; aprobadas: Id[] };
  /** Lo que hace falta aprobado para rendir ('todas' = todo el plan). */
  requiereParaRendir: Id[] | 'todas';
  /** Materias para cuyo cursado esta es correlativa. */
  desbloqueaCursar: Id[];
  /** Materias para cuyo final esta es correlativa. */
  desbloqueaRendir: Id[];
}

/** Relaciones directas de una materia. Las correlativas inversas se calculan recorriendo el plan. */
export function relaciones(plan: Plan, id: Id): Relaciones {
  const todas = [...plan.materias, ...plan.electivas];
  const actual = todas.find(m => m.id === id);
  const requiere = actual?.correlativas.cursar ?? { regularizadas: [], aprobadas: [] };
  const desbloqueaCursar: Id[] = [];
  const desbloqueaRendir: Id[] = [];
  for (const m of todas) {
    if (m.id === id) continue;
    const c = m.correlativas;
    if (c.cursar.regularizadas.includes(id) || c.cursar.aprobadas.includes(id)) desbloqueaCursar.push(m.id);
    if (c.rendir.aprobadas !== 'todas' && c.rendir.aprobadas.includes(id)) desbloqueaRendir.push(m.id);
  }
  return {
    requiere: { regularizadas: [...requiere.regularizadas], aprobadas: [...requiere.aprobadas] },
    requiereParaRendir: actual ? (actual.correlativas.rendir.aprobadas === 'todas' ? 'todas' : [...actual.correlativas.rendir.aprobadas]) : [],
    desbloqueaCursar,
    desbloqueaRendir,
  };
}

/** Todas las materias relacionadas con `id` (para resaltarlas en el mapa), con su tipo de relación. */
export function relacionadas(plan: Plan, id: Id): Map<Id, 'requisito' | 'desbloquea'> {
  const r = relaciones(plan, id);
  const mapa = new Map<Id, 'requisito' | 'desbloquea'>();
  for (const x of [...r.requiere.regularizadas, ...r.requiere.aprobadas]) mapa.set(x, 'requisito');
  if (r.requiereParaRendir !== 'todas') for (const x of r.requiereParaRendir) if (!mapa.has(x)) mapa.set(x, 'requisito');
  for (const x of [...r.desbloqueaCursar, ...r.desbloqueaRendir]) if (!mapa.has(x)) mapa.set(x, 'desbloquea');
  return mapa;
}

/** Cómo tiene que estar `requerida` para `materia`: regular o aprobada para cursarla, y si hace falta aprobada para rendirla. */
export interface Exigencia {
  cursar: 'regular' | 'aprobada' | null;
  rendir: boolean;
}

export function exigencia(plan: Plan, materia: Id, requerida: Id): Exigencia {
  const m = [...plan.materias, ...plan.electivas].find(x => x.id === materia);
  if (!m) return { cursar: null, rendir: false };
  const c = m.correlativas;
  const cursar = c.cursar.aprobadas.includes(requerida) ? 'aprobada' : c.cursar.regularizadas.includes(requerida) ? 'regular' : null;
  return { cursar, rendir: c.rendir.aprobadas !== 'todas' && c.rendir.aprobadas.includes(requerida) };
}

/** Texto corto para la tarjeta: qué estado se le pide a la correlativa. Promoción y final son lo mismo: aprobada. */
export function textoExigencia(e: Exigencia): string {
  if (e.cursar === 'aprobada') return 'aprobada';
  if (e.cursar === 'regular') return 'regular';
  return e.rendir ? 'aprobada p/ rendir' : '';
}

// ---------- Zoom del mapa ----------

/** Topes del zoom: ni tan chico que no se lea, ni tan grande que no entre una tarjeta. */
export const ESCALA_MIN = 0.4;
export const ESCALA_MAX = 1.6;
export const PASO_ESCALA = 0.15;

export function limitarEscala(x: number): number {
  if (!Number.isFinite(x)) return 1;
  return Math.round(Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, x)) * 100) / 100;
}

/** La escala para ver el mapa entero a lo ancho, sin pasar de 1 ni bajar del tope. */
export function escalaAjustada(anchoVisible: number, anchoNatural: number): number {
  if (anchoVisible <= 0 || anchoNatural <= 0) return 1;
  return limitarEscala(Math.min(1, anchoVisible / anchoNatural));
}
