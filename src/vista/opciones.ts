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

/** La que reemplaza un recuperatorio, o ella misma: de ahí salen las opciones que valen. */
export const originalDe = (e: Evaluacion, evaluaciones: Evaluacion[]): Evaluacion => evaluaciones.find(o => o.id === reemplazaA(e, evaluaciones)) ?? e;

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

/** Por qué un valor de las opciones no vale. Ausente (`undefined`) siempre vale. */
function errorDeValor(e: Partial<Evaluacion>): string | null {
  for (const k of ['conceptual', 'opcional'] as const) if (e[k] !== undefined && e[k] !== true) return `${k}: debe ser true o no estar`;
  if (e.resultado !== undefined && e.resultado !== 'aprobado' && e.resultado !== 'desaprobado') return 'resultado: debe ser uno de aprobado, desaprobado';
  if (e.minimo !== undefined && !(Number.isFinite(e.minimo) && e.minimo >= 1 && e.minimo <= 10)) return 'minimo: debe ser un número entre 1 y 10';
  return e.frena !== undefined && e.frena !== 'promocion' ? 'frena: debe ser uno de promocion' : null;
}

/** Por qué esas opciones no valen, o null. La usan igual el lector del backup y las escrituras. */
export function errorDeEvaluacion(e: Partial<Evaluacion>): string | null {
  const valor = errorDeValor(e);
  if (valor) return valor;
  if (e.conceptual) {
    if (e.nota != null) return 'una evaluación de aprobado o desaprobado no lleva nota';
    if (e.peso !== undefined) return 'una evaluación de aprobado o desaprobado no lleva porcentaje';
    if (e.minimo !== undefined) return 'una evaluación de aprobado o desaprobado no lleva nota mínima';
  } else if (e.resultado !== undefined) return 'resultado es solo para una evaluación de aprobado o desaprobado';
  if (e.opcional && e.minimo !== undefined) return 'una evaluación opcional no lleva nota mínima';
  if (e.frena !== undefined && e.minimo === undefined && !e.conceptual) return 'frena es solo para una nota mínima o una de aprobado o desaprobado';
  return null;
}

export const errorDeValorMejores = (n: unknown): string | null =>
  Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 60 ? null : 'mejores: debe ser un entero entre 1 y 60';

/** «Cuentan las mejores» no va con porcentajes, ni en la parte de puntos (ahí el porcentaje son los puntos). */
export function errorDeMejores(parte: Pick<ParteCursada, 'id' | 'nombre' | 'mejores'>, pesos: (number | undefined)[]): string | null {
  if (parte.mejores === undefined) return null;
  const valor = errorDeValorMejores(parte.mejores);
  if (valor) return valor;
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

// ---------- Lo que un veredicto todavía no puede decir ----------

/** Las opcionales con número que están sin cargar. */
export const opcionalesVacias = (evaluaciones: Evaluacion[]) => efectivas(evaluaciones).filter(x => x.e.opcional && !x.e.conceptual && x.nota === null).map(x => x.e);

export const conOpcionalesEn = (evaluaciones: Evaluacion[], nota: number): Evaluacion[] => {
  const vacias = new Set(opcionalesVacias(evaluaciones).map(e => e.id));
  return evaluaciones.map(e => (vacias.has(e.id) ? { ...e, nota } : e));
};

export const hayObligatoriaCargada = (evaluaciones: Evaluacion[]) => efectivas(evaluaciones).some(x => !x.e.opcional && !faltaCargar(x));

type Resultado = { estado: 'cumple' | 'no-cumple' | 'pendiente'; detalles: string[] };

/**
 * Solo con las opciones nuevas: no hay «cumple» sin ninguna obligatoria cargada, ni «no alcanza» mientras una opcional
 * vacía todavía pueda salvarlo (`conDiez` repite la cuenta con 10 en ellas).
 */
export function ajustar<T extends Resultado>(r: T | undefined, evaluaciones: Evaluacion[], hayObligatoria: boolean, conDiez: (llenas: Evaluacion[]) => Resultado | undefined, puedeSumar: (e: Evaluacion) => boolean = () => true): T | Resultado | undefined {
  if (!r || !usaOpciones({ evaluaciones })) return r;
  if (r.estado === 'cumple' && !hayObligatoria) return { ...r, estado: 'pendiente', detalles: [...r.detalles, 'Todavía no cargaste ninguna obligatoria.'] };
  if (r.estado !== 'no-cumple') return r;
  // Una sin parte válida no puede mover nada: no se la nombra
  const vacias = opcionalesVacias(evaluaciones).filter(puedeSumar);
  if (!vacias.length || conDiez(conOpcionalesEn(evaluaciones, 10))?.estado === 'no-cumple') return r;
  const nombres = vacias.map(e => `«${e.nombre}»`).join(', ');
  return { ...r, estado: 'pendiente', detalles: [`Con lo cargado no alcanza, pero todavía puede sumar ${nombres} (opcional).`] };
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

// ---------- Cómo se muestra ----------

type ConValor = Pick<Evaluacion, 'conceptual' | 'resultado' | 'nota'>;

/** «Aprobado», «Desaprobado», el número o «–». */
export function textoValor(e: ConValor): string {
  if (e.conceptual) return e.resultado === 'aprobado' ? 'Aprobado' : e.resultado === 'desaprobado' ? 'Desaprobado' : '–';
  return e.nota === null ? '–' : escribir(e.nota);
}

/** Como textoValor, pero lo vacío se dice con palabras. */
export function textoEstado(e: ConValor): string {
  if (e.conceptual) return e.resultado ? textoValor(e) : 'sin cargar';
  return e.nota === null ? 'sin nota' : textoValor(e);
}

/** Las opciones que usa una evaluación, en pocas palabras. Con el resultado a la vista no se repite cómo se califica. `minimoEscrito` es el del borrador del editor. */
export function marcas(e: Pick<Evaluacion, 'conceptual' | 'resultado' | 'minimo' | 'frena' | 'opcional'>, minimoEscrito?: string): string[] {
  const hasta = e.frena === 'promocion' && !e.opcional ? ' para promocionar' : '';
  const minimo = minimoEscrito?.trim() || (e.minimo === undefined ? '' : escribir(e.minimo));
  return [
    ...(e.conceptual && !e.resultado ? [`aprobado o desaprobado${hasta}`] : []),
    ...(e.conceptual && e.resultado && hasta ? ['solo para promocionar'] : []),
    ...(minimo && !e.conceptual && !e.opcional ? [`mínimo ${minimo}${hasta}`] : []),
    ...(e.opcional ? ['opcional'] : []),
  ];
}

/** El color que sale del resultado o del mínimo propio de `e`; null si vale el de siempre. `de` es la que tiene el valor. */
export function tonoValor(e: Evaluacion, de: Evaluacion = e): 'aprobada' | 'recursar' | 'bloqueada' | null {
  if (e.conceptual) {
    if (e.opcional || de.resultado === undefined) return 'bloqueada';
    return de.resultado === 'aprobado' ? 'aprobada' : 'recursar';
  }
  if (e.minimo === undefined || de.nota === null) return null;
  return de.nota >= e.minimo - EPS ? 'aprobada' : 'recursar';
}

/** Por qué algo ya cargado no cuenta. De una conceptual no se dice: ya lo dice su marca. */
export function textoNoCuenta(c: Conteo | undefined, de: Evaluacion): string | null {
  return c && !c.cuenta && c.motivo !== 'conceptual' && cargada(de) ? textoConteo(c) : null;
}

/** Cuando no hay total: un resultado cargado no es «no hay notas». */
export function textoSinTotal(evaluaciones: Evaluacion[]): string {
  return evaluaciones.some(e => e.resultado !== undefined) ? 'Sin promedio: todavía no hay notas con número' : 'Todavía no hay notas cargadas';
}
