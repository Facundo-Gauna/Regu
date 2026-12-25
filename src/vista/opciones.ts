// Las reglas de «aprobado o desaprobado», «nota mínima propia», «opcional» y «cuentan las mejores N», en un solo lugar:
// las usan el backup, las acciones y los cálculos.

import type { Cursada, Evaluacion, Id, ParteCursada, SistemaNotas } from '../motor/tipos.ts';

/** Id de la única parte de la estructura de una regla por puntos: ahí cada nota lleva sus puntos como porcentaje. */
export const PARTE_PUNTOS = 'puntos';

const EPS = 1e-9;

export const NIVELES = ['promocion', 'regular'] as const;
export type Nivel = (typeof NIVELES)[number];

export const aplica = (frena: Evaluacion['frena'], nivel: Nivel) => frena !== 'promocion' || nivel === 'promocion';

const conOpcion = (e: Partial<Pick<Evaluacion, 'conceptual' | 'resultado' | 'minimo' | 'frena' | 'opcional'>>) => e.conceptual !== undefined || e.resultado !== undefined || e.minimo !== undefined || e.frena !== undefined || e.opcional !== undefined;

export function usaOpciones(c: Pick<Cursada, 'evaluaciones' | 'estructura'>): boolean {
  return !!c.evaluaciones?.some(conOpcion) || !!c.estructura?.partes.some(p => p.mejores !== undefined);
}

export function sistemaUsaOpciones(s: SistemaNotas): boolean {
  return s.evaluaciones.some(conOpcion) || !!s.partes?.some(p => p.mejores !== undefined);
}

/** Ya tiene nota o resultado. */
export const cargada = (e: Evaluacion) => (e.conceptual ? e.resultado !== undefined : e.nota !== null);

/** Un recuperatorio ocupa el lugar de la que reemplaza, si las dos se califican igual: un número no aprueba una conceptual. */
export function reemplazaA(e: Evaluacion, evaluaciones: Evaluacion[]): Id | null {
  if (e.tipo !== 'recuperatorio' || !e.reemplazaA || e.reemplazaA === e.id) return null;
  return evaluaciones.some(o => o.id === e.reemplazaA && !o.conceptual === !e.conceptual) ? e.reemplazaA : null;
}

/** Cada evaluación con el recuperatorio que la reemplaza. Las opciones son las de la original. */
export interface Efectiva {
  e: Evaluacion;
  /** El recuperatorio ya cargado que ocupa su lugar. */
  recu?: Evaluacion;
  nota: number | null;
  resultado?: Evaluacion['resultado'];
}

export function efectivas(evaluaciones: Evaluacion[]): Efectiva[] {
  const recus = new Map<Id, Evaluacion>();
  for (const e of evaluaciones) {
    const otra = reemplazaA(e, evaluaciones);
    if (otra && cargada(e)) recus.set(otra, e);
  }
  return evaluaciones
    .filter(e => !reemplazaA(e, evaluaciones))
    .map(e => {
      const recu = recus.get(e.id);
      const de = recu ?? e;
      return { e, ...(recu ? { recu } : {}), nota: de.nota, ...(de.resultado ? { resultado: de.resultado } : {}) };
    });
}

export const faltaCargar = (x: Efectiva) => (x.e.conceptual ? x.resultado === undefined : x.nota === null);

// ---------- Invariantes ----------

/** Por qué esa combinación de opciones no vale, o null. */
export function errorDeEvaluacion(e: Partial<Evaluacion>): string | null {
  if (e.conceptual) {
    if (e.nota != null) return 'una evaluación de aprobado o desaprobado no lleva nota';
    if (e.peso !== undefined) return 'una evaluación de aprobado o desaprobado no lleva porcentaje';
    if (e.minimo !== undefined) return 'una evaluación de aprobado o desaprobado no lleva nota mínima';
  } else if (e.resultado !== undefined) return 'resultado es solo para una evaluación de aprobado o desaprobado';
  if (e.opcional && e.minimo !== undefined) return 'una evaluación opcional no lleva nota mínima';
  if (e.frena !== undefined && e.minimo === undefined && !e.conceptual) return 'frena es solo para una nota mínima o una de aprobado o desaprobado';
  return null;
}

/** «Cuentan las mejores» no va con porcentajes, ni en la parte de puntos (ahí el porcentaje son los puntos). */
export function errorDeMejores(parte: Pick<ParteCursada, 'id' | 'nombre' | 'mejores'>, pesos: (number | undefined)[]): string | null {
  if (parte.mejores === undefined) return null;
  if (!Number.isInteger(parte.mejores) || parte.mejores < 1 || parte.mejores > 60) return 'mejores: debe ser un entero entre 1 y 60';
  if (parte.id === PARTE_PUNTOS) return `«${parte.nombre}»: la parte de puntos no admite «cuentan las mejores»`;
  return pesos.some(p => p !== undefined) ? `«${parte.nombre}»: «cuentan las mejores» no va con porcentajes` : null;
}

/** El primer problema de una cursada, o null. Lo guardado nunca puede tener uno: después no se podría leer. */
export function errorDeCursada(c: Pick<Cursada, 'evaluaciones' | 'estructura'>): string | null {
  const evaluaciones = c.evaluaciones ?? [];
  for (const e of evaluaciones) {
    const error = errorDeEvaluacion(e);
    if (error) return `«${e.nombre}»: ${error}`;
  }
  for (const p of c.estructura?.partes ?? []) {
    const error = errorDeMejores(p, evaluaciones.filter(e => e.parte === p.id).map(e => e.peso));
    if (error) return error;
  }
  return null;
}

// ---------- Exigencias ----------

export interface Exigencias {
  fallan: string[];
  faltan: string[];
}

const escribir = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 });

/** Lo que piden para ese nivel las conceptuales y las notas mínimas propias. Se suma a lo que pida el resto. */
export function exigencias(evaluaciones: Evaluacion[], nivel: Nivel): Exigencias {
  const r: Exigencias = { fallan: [], faltan: [] };
  for (const x of efectivas(evaluaciones)) {
    if (x.e.opcional) continue;
    const nombre = `«${x.e.nombre}»`;
    if (x.e.conceptual) {
      if (!aplica(x.e.frena, nivel)) continue;
      if (x.resultado === 'desaprobado') r.fallan.push(`${nombre} quedó desaprobada.`);
      else if (x.resultado === undefined) r.faltan.push(`${nombre} tiene que quedar aprobada.`);
      continue;
    }
    const minimos = [x.e, x.recu].flatMap(e => (e && e.minimo !== undefined && aplica(e.frena, nivel) ? [e.minimo] : []));
    if (!minimos.length) continue;
    const min = Math.max(...minimos);
    if (x.nota === null) r.faltan.push(`Falta ${nombre}: se pide ${escribir(min)} o más.`);
    else if (x.nota < min - EPS) r.fallan.push(`${nombre} (${escribir(x.nota)}) no llega a ${escribir(min)}, su nota mínima.`);
  }
  return r;
}

/** Suma las exigencias a un resultado: solo puede empeorarlo. */
export function exigir<T extends { estado: 'cumple' | 'no-cumple' | 'pendiente'; detalles: string[] }>(r: T | undefined, evaluaciones: Evaluacion[], nivel: Nivel): T | { estado: 'cumple' | 'no-cumple' | 'pendiente'; detalles: string[] } | undefined {
  const { fallan, faltan } = exigencias(evaluaciones, nivel);
  if (fallan.length) return { ...r, estado: 'no-cumple', detalles: [...(r?.detalles ?? []), ...fallan] };
  if (!r || !faltan.length) return r;
  return { ...r, estado: r.estado === 'cumple' ? 'pendiente' : r.estado, detalles: [...r.detalles, ...faltan] };
}

// ---------- Qué cuenta ----------

export interface Opcional<T> {
  clave: T;
  nota: number;
  peso: number;
}

/** El mejor promedio: a la base se le suma cada opcional solo si lo sube (de mayor a menor). */
export function mejorPromedio<T>(suma: number, peso: number, opcionales: Opcional<T>[]): { suma: number; peso: number; cuentan: Set<T> } {
  const cuentan = new Set<T>();
  for (const o of opcionales.toSorted((a, b) => b.nota - a.nota)) {
    if (peso > 0 && !(o.nota > suma / peso + EPS)) break;
    suma += o.nota * o.peso;
    peso += o.peso;
    cuentan.add(o.clave);
  }
  return { suma, peso, cuentan };
}

export interface Conteo {
  cuenta: boolean;
  motivo?: 'mejores' | 'opcional' | 'conceptual' | 'sin-nota' | 'sin-porcentaje' | 'sin-parte' | 'reemplazada';
  /** Con `mejores`: cuántas cuentan. */
  mejores?: number;
}

export function textoConteo(c: Conteo | undefined): string | null {
  switch (c?.motivo) {
    case 'mejores': return `No cuenta: están las mejores ${c.mejores}`;
    case 'opcional': return 'No cuenta: bajaría el promedio';
    case 'conceptual': return 'No entra en el promedio';
    case 'sin-porcentaje': return 'No cuenta: le falta el porcentaje';
    case 'sin-parte': return 'Sin parte: no cuenta';
    default: return null;
  }
}
