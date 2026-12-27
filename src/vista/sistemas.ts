// Sistemas de notas: formas comunes de calificar una cursada, listas para usar, y las que arma cada uno para reutilizar.
// Son un punto de partida: la planificación de cada cátedra manda, y todo se puede ajustar después.

import type { CondicionNotas, CriterioAprobacion, Cursada, EstructuraCursada, Evaluacion, Id, SistemaNotas, TipoEvaluacion } from '../motor/tipos.ts';
import { reemplazaA } from './opciones.ts';

const ev = (nombre: string, tipo: TipoEvaluacion = 'parcial') => ({ nombre, tipo });

/** Las formas más comunes. Los nombres dicen lo que piden, para no tener que abrirlas. */
export const SISTEMAS_GENERICOS: SistemaNotas[] = [
  {
    id: 'g-2p-cada-8-6', nombre: '2 parciales: promoción con 8, regular con 6',
    evaluaciones: [ev('Parcial 1'), ev('Parcial 2')],
    criterio: { promocion: { cadaInstanciaMin: 8 }, regular: { cadaInstanciaMin: 6 }, instancias: 2 },
  },
  {
    id: 'g-2p-cada-7-6', nombre: '2 parciales: promoción con 7, regular con 6',
    evaluaciones: [ev('Parcial 1'), ev('Parcial 2')],
    criterio: { promocion: { cadaInstanciaMin: 7 }, regular: { cadaInstanciaMin: 6 }, instancias: 2 },
  },
  {
    id: 'g-2p-prom-8', nombre: '2 parciales: promedio 8 para promoción, 6 en cada uno para regular',
    evaluaciones: [ev('Parcial 1'), ev('Parcial 2')],
    criterio: { promocion: { cadaInstanciaMin: 6, promedioMin: 8 }, regular: { cadaInstanciaMin: 6 }, instancias: 2 },
  },
  {
    id: 'g-3p-cada-7-6', nombre: '3 parciales: promoción con 7, regular con 6',
    evaluaciones: [ev('Parcial 1'), ev('Parcial 2'), ev('Parcial 3')],
    criterio: { promocion: { cadaInstanciaMin: 7 }, regular: { cadaInstanciaMin: 6 }, instancias: 3 },
  },
  {
    id: 'g-2p-tp-prom', nombre: '2 parciales y un TP: promedio 8 para promoción, 6 para regular',
    evaluaciones: [ev('Parcial 1'), ev('Parcial 2'), ev('Trabajo práctico', 'tp')],
    criterio: { promocion: { promedioMin: 8 }, regular: { promedioMin: 6 }, instancias: 3 },
  },
];

const nota = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 });

function frase(c: CondicionNotas): string {
  const partes: string[] = [];
  if (c.cadaInstanciaMin !== undefined) partes.push(`${nota(c.cadaInstanciaMin)} en cada nota`);
  if (c.promedioMin !== undefined) partes.push(`promedio ${nota(c.promedioMin)}`);
  return partes.join(' y ');
}

/** «Promoción: 8 en cada nota · Regular: 6 en cada nota». */
export function describirCriterio(c: CriterioAprobacion): string {
  return `Promoción: ${frase(c.promocion)} · Regular: ${frase(c.regular)}`;
}

/** Las opciones que son reglas (nunca el resultado). */
function reglasDe({ conceptual, minimo, frena, opcional }: Pick<Evaluacion, 'conceptual' | 'minimo' | 'frena' | 'opcional'>): Pick<Evaluacion, 'conceptual' | 'minimo' | 'frena' | 'opcional'> {
  return { ...(conceptual ? { conceptual } : {}), ...(minimo !== undefined ? { minimo } : {}), ...(frena ? { frena } : {}), ...(opcional ? { opcional } : {}) };
}

export type FormaNotas = Pick<SistemaNotas, 'evaluaciones' | 'partes'>;

/** Qué evaluaciones y partes tiene una cursada, sin notas ni fechas. */
export function formaDeCursada(c: Cursada): FormaNotas {
  const partes = c.estructura?.partes ?? [];
  // Un recuperatorio que reemplaza a otra nota no es parte del sistema: se agrega cuando hace falta
  const evaluaciones = (c.evaluaciones ?? [])
    .filter(e => !e.reemplazaA)
    .map(e => {
      const i = partes.findIndex(p => p.id === e.parte);
      return { nombre: e.nombre, tipo: e.tipo, ...(i >= 0 ? { parte: i } : {}), ...(e.peso !== undefined ? { peso: e.peso } : {}), ...reglasDe(e) };
    });
  return { evaluaciones, ...(partes.length ? { partes: partes.map(p => ({ nombre: p.nombre, peso: p.peso, ...(p.mejores !== undefined ? { mejores: p.mejores } : {}) })) } : {}) };
}

/** Arma un sistema con lo que tiene la cursada (nombres, partes, porcentajes y cómo se aprueba). null si falta cómo se aprueba. */
export function sistemaDeCursada(c: Cursada, nombre: string, id: Id): SistemaNotas | null {
  if (!c.criterio) return null;
  return { id, nombre: nombre.trim(), ...formaDeCursada(c), criterio: structuredClone(c.criterio) };
}

/**
 * «¿Cuántas notas se toman?» en una lista con las que ya había: cada obligatoria con número suma una (un recuperatorio
 * ocupa el lugar de la que reemplaza). Con cualquiera con número de más (también opcional, que puede subir el promedio),
 * nunca se piden menos que las nuevas: mientras falte una de ellas, no se llega a «cumplís».
 */
export function instanciasCon(pide: number, nuevas: Evaluacion[], resto: Evaluacion[]): number {
  const todas = [...nuevas, ...resto];
  const deMas = resto.filter(e => !e.conceptual && !reemplazaA(e, todas));
  if (!deMas.length) return pide;
  const obligatorias = nuevas.filter(e => !e.conceptual && !e.opcional && !reemplazaA(e, todas)).length;
  return Math.min(60, Math.max(pide, obligatorias) + deMas.filter(e => !e.opcional).length);
}

/**
 * Lo que queda en la cursada al usar un sistema: las notas que ya había se conservan (y si se llaman igual que una del
 * sistema, ocupan su lugar); las que faltan se agregan vacías.
 */
export function aplicarSistema(c: Cursada, s: SistemaNotas, nuevoId: () => Id): { estructura: EstructuraCursada | null; evaluaciones: Evaluacion[]; criterio: CriterioAprobacion } {
  const partes = (s.partes ?? []).map(p => ({ id: nuevoId(), nombre: p.nombre, peso: p.peso, ...(p.mejores !== undefined ? { mejores: p.mejores } : {}) }));
  const existentes = (c.evaluaciones ?? []).map(e => {
    const copia = { ...e };
    delete copia.parte;
    delete copia.peso;
    return copia;
  });
  const usadas = new Set<Id>();
  const delSistema: Evaluacion[] = s.evaluaciones.map(x => {
    // Algo cargado nunca cambia de cómo se califica: si no coincide, queda aparte
    const igual = existentes.find(e => !usadas.has(e.id) && e.nombre.trim().toLowerCase() === x.nombre.trim().toLowerCase()
      && (!e.conceptual === !x.conceptual || (!e.conceptual && e.nota === null)));
    if (igual) usadas.add(igual.id);
    const parte = x.parte !== undefined ? partes[x.parte]?.id : undefined;
    const e: Evaluacion = { ...(igual ?? { id: nuevoId(), nombre: x.nombre, tipo: x.tipo, nota: null }), ...(parte ? { parte } : {}), ...(x.peso !== undefined ? { peso: x.peso } : {}) };
    // Valen las reglas del sistema; un mínimo que ya tenía se conserva si el sistema no dice otro
    delete e.opcional;
    Object.assign(e, reglasDe(x));
    if (e.conceptual || e.opcional) delete e.minimo;
    if (e.conceptual) delete e.peso;
    if (e.minimo === undefined && !e.conceptual) delete e.frena;
    return e;
  });
  // Las que no coinciden con ninguna quedan: con partes van a la primera para que sigan contando
  const resto = existentes.filter(e => !usadas.has(e.id)).map(e => (partes[0] && !e.reemplazaA ? { ...e, parte: partes[0].id } : e));
  const criterio = structuredClone(s.criterio);
  if (criterio.instancias && !partes.length) criterio.instancias = instanciasCon(criterio.instancias, delSistema, resto);
  return { estructura: partes.length ? { partes } : null, evaluaciones: [...delSistema, ...resto], criterio };
}
