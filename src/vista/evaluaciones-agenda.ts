// Parciales y entregas con fecha de las materias en curso: qué viene, por cuáles hay que preguntar la nota y cómo se ven
// en el calendario. «Hoy» es el de la app (puede estar simulado). Tener fecha no quiere decir que ya se tomó.

import type { Cursada, Evaluacion, Fecha, Id } from '../motor/tipos.ts';
import { esFechaValida } from '../motor/fechas.ts';
import type { ItemAgenda } from './agenda.ts';
import { diasEntre } from './formato.ts';
import { enCurso, type ItemLista } from './materias.ts';
import { cargada, originalDe, reemplazaA, textoValor } from './opciones.ts';

export interface EvaluacionFechada {
  /** Materia, cursada y evaluación: no cambia si cambian la fecha o el nombre. */
  clave: string;
  materiaId: Id;
  materia: string;
  cursadaId: string;
  evaluacion: Evaluacion;
  fecha: Fecha;
}

/** Todas las evaluaciones con fecha de las cursadas en curso, por fecha. */
export function evaluacionesConFecha(items: ItemLista[]): EvaluacionFechada[] {
  return enCurso(items)
    .flatMap(({ item, cursada }) => (cursada.evaluaciones ?? []).flatMap(e => (e.fecha
      ? [{ clave: `${item.id}/${cursada.id}/${e.id}`, materiaId: item.id, materia: item.nombre, cursadaId: cursada.id, evaluacion: e, fecha: e.fecha }]
      : [])))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.materia.localeCompare(b.materia) || a.evaluacion.nombre.localeCompare(b.evaluacion.nombre));
}

const evaluacionesDe = (items: ItemLista[], x: EvaluacionFechada) =>
  enCurso(items).find(c => c.item.id === x.materiaId)?.cursada.evaluaciones ?? [];

/** El recuperatorio ya cargado que ocupa su lugar, si lo hay. */
const reemplazo = (e: Evaluacion, evaluaciones: Evaluacion[]) => evaluaciones.find(o => cargada(o) && reemplazaA(o, evaluaciones) === e.id);

/**
 * Lo que falta cargar. `proximas`: de hoy en adelante. `pasadas`: las que ya fueron y hay que pedir la nota (una opcional
 * no se pide). No entran las reemplazadas por un recuperatorio cargado.
 */
export function evaluacionesAgenda(items: ItemLista[], hoy: Fecha): { proximas: EvaluacionFechada[]; pasadas: EvaluacionFechada[] } {
  const faltan = evaluacionesConFecha(items).filter(x => !cargada(x.evaluacion) && !reemplazo(x.evaluacion, evaluacionesDe(items, x)));
  return {
    proximas: faltan.filter(x => x.fecha >= hoy),
    pasadas: faltan.filter(x => x.fecha < hoy && !originalDe(x.evaluacion, evaluacionesDe(items, x)).opcional),
  };
}

function detalle(x: EvaluacionFechada, evaluaciones: Evaluacion[], hoy: Fecha): string | undefined {
  const e = x.evaluacion;
  if (cargada(e)) return e.conceptual ? textoValor(e) : `Nota: ${textoValor(e)}`;
  const otra = reemplazo(e, evaluaciones);
  if (otra) return `Reemplazada por «${otra.nombre}»`;
  return x.fecha < hoy ? `Todavía sin ${e.conceptual ? 'resultado' : 'nota'}` : undefined;
}

/** Como ítems de la agenda (lista, mes y .ics): un evento de un día cada una. */
export function itemsDeAgenda(lista: EvaluacionFechada[], items: ItemLista[], hoy: Fecha): ItemAgenda[] {
  return lista.map(x => {
    const texto = detalle(x, evaluacionesDe(items, x), hoy);
    return {
      clave: `evaluacion-${x.materiaId}-${x.cursadaId}-${x.evaluacion.id}`,
      tipo: 'evaluacion',
      titulo: `${x.evaluacion.nombre} · ${x.materia}`,
      ...(texto ? { detalle: texto } : {}),
      desde: x.fecha,
      hasta: x.fecha,
      evaluacion: { materiaId: x.materiaId, cursadaId: x.cursadaId, evaluacionId: x.evaluacion.id },
    };
  });
}

// ---------- «Todavía no» ----------

/** Días que «Todavía no» calla la pregunta. */
export const DIAS_CALLADA = 7;

/** Una pregunta por la nota que se calló, y qué día. Va en las preferencias, no en los datos. */
export interface Callada {
  clave: string;
  fecha: Fecha;
}

const esCallada = (c: unknown): c is Callada => {
  const x = c as Partial<Callada> | null;
  return typeof x?.clave === 'string' && typeof x.fecha === 'string' && esFechaValida(x.fecha);
};

/** Lo guardado que se entiende: cualquier otra cosa se ignora. */
const validas = (calladas: unknown): Callada[] => (Array.isArray(calladas) ? calladas.filter(esCallada) : []);

/** Suma un «Todavía no» y de paso saca los vencidos. */
export function callar(previas: unknown, clave: string, hoy: Fecha): Callada[] {
  return [...validas(previas).filter(c => c.clave !== clave && diasEntre(c.fecha, hoy) < DIAS_CALLADA), { clave, fecha: hoy }];
}

/** Las que no están calladas hoy. Un «Todavía no» posterior a hoy (fecha simulada hacia atrás) no vale. */
export function sinCalladas(lista: EvaluacionFechada[], calladas: unknown, hoy: Fecha): EvaluacionFechada[] {
  const vigentes = new Set(validas(calladas).filter(c => c.fecha <= hoy && diasEntre(c.fecha, hoy) < DIAS_CALLADA).map(c => c.clave));
  return lista.filter(x => !vigentes.has(x.clave));
}

/** La evaluación que pide un enlace «Cargar»: solo si existe y está sin cargar. */
export function evaluacionPedida(cursada: Pick<Cursada, 'evaluaciones'>, id: string | undefined): Evaluacion | null {
  return cursada.evaluaciones?.find(e => e.id === id && !cargada(e)) ?? null;
}
