// Cuentas de una cursada con estructura propia: partes ponderadas, cada una con sus evaluaciones.
//
// Igual que el resto del seguimiento, NO promete resultados: dice qué pasa con lo cargado y qué haría falta.

import type { CriterioAprobacion, CondicionNotas, Cursada, EstructuraCursada, Evaluacion, ParteCursada, ReglaCursada, SistemaNotas, Umbrales } from '../motor/tipos.ts';
import { formatearNota, type EstadoCondicion, type ResultadoNivel } from './seguimiento.ts';
import { ajustar, aplica, cargada, conOpcionalesEn, efectivas, exigir, faltaCargar, hayObligatoriaCargada, opcionalesVacias, mejorPromedio, PARTE_PUNTOS, reemplazaA, usaOpciones, type Conteo, type Nivel } from './opciones.ts';

export const MINIMO_PARTE_GENERAL = 6;
/** Tolerancia para que «exactamente 7» no quede en 6,999999… */
const EPS = 1e-9;

/**
 * Para cargar una nota en una parte: si hay que pedirle el porcentaje (las otras lo usan, o es la de puntos) y cuánto
 * suman las demás. `propia` es la que se está editando.
 */
export function porcentajeDeParte(evaluaciones: Evaluacion[], parte: string, propia?: string): { pide: boolean; otras: number } {
  if (!parte) return { pide: false, otras: 0 };
  // Las de aprobado o desaprobado no llevan porcentaje
  if (evaluaciones.some(e => e.id === propia && e.conceptual)) return { pide: false, otras: 0 };
  // Un recuperatorio que reemplaza a otra usa su lugar: no suma. Las opcionales suman aparte
  const suyas = evaluaciones.filter(e => e.parte === parte && !(e.tipo === 'recuperatorio' && e.reemplazaA) && !e.conceptual && !e.opcional);
  const otras = suyas.reduce((s, e) => s + (e.id === propia ? 0 : (e.peso ?? 0)), 0);
  return { pide: parte === PARTE_PUNTOS || suyas.some(e => e.peso !== undefined), otras };
}

/** Un porcentaje escrito, con coma o punto. null si no es un número entre 0 y 100 (sin el cero). */
export function leerPorcentaje(texto: string): number | null {
  const n = Number(texto.replace(',', '.'));
  return n > 0 && n <= 100 ? n : null;
}

export interface ItemParte {
  evaluacion: Evaluacion;
  /** El recuperatorio que la reemplaza, si lo hay. */
  reemplazo?: Evaluacion;
  /** Un recuperatorio cargado todavía sin nota. */
  pendiente?: Evaluacion;
  /** La nota que cuenta (la del recuperatorio si la reemplazó). */
  nota: number | null;
  /** Fracción dentro de la parte, de 0 a 1. */
  fraccion: number;
  /** Solo si no cuenta en el promedio: por qué. */
  noCuenta?: Conteo;
}

export interface ParteCalculada {
  parte: ParteCursada;
  /** Fracción de la nota total, de 0 a 1. */
  fraccion: number;
  items: ItemParte[];
  /** Promedio ponderado de lo cargado. */
  nota: number | null;
  completa: boolean;
  estado: 'aprobada' | 'desaprobada' | 'pendiente';
  /** Un problema en los porcentajes: mientras esté, no se concluye nada. */
  aviso?: string;
}

/** Cómo se arma una parte: `pesa` false es una con solo opcionales o conceptuales, que no suma en los 100. */
type ParteArmada = ParteCalculada & { pesa: boolean };

export interface CalculoEstructura {
  partes: ParteCalculada[];
  sinParte: Evaluacion[];
  total: number | null;
  minimoParte: number;
  /** true si el mínimo por parte es el general, no uno que fijó el alumno. */
  minimoSinConfirmar: boolean;
  promocion: ResultadoNivel;
  regular: ResultadoNivel;
}

/** Como formatearNota, pero sin redondear hacia arriba un valor que no llega: nunca «7 · no alcanza». */
export function formatearContra(n: number, minimo: number): string {
  if (n >= minimo - EPS) return formatearNota(n);
  return formatearNota(Math.floor(n * 100 + EPS) / 100);
}

export function formatearTotal(n: number, u: Umbrales): string {
  const engañoso = [u.promocion, u.regular].find(t => n < t - EPS && Math.round(n * 100) / 100 >= t);
  return formatearContra(n, engañoso ?? 0);
}

/**
 * La estructura que sale de una regla de cátedra por partes: las mismas partes (con sus ids, así las notas cuentan
 * para la regla), el mínimo por parte y las evaluaciones de cada una con su porcentaje. Sin notas. null si la regla
 * no es por partes.
 */
export function estructuraDeRegla(regla: ReglaCursada): { estructura: EstructuraCursada; evaluaciones: SistemaNotas['evaluaciones'] } | null {
  if (regla.tipo !== 'partes' || !regla.partes?.length) return null;
  const partes = regla.partes;
  const mismoMin = partes.every(p => p.min === partes[0]!.min);
  const promocion = regla.promocion?.promedioMin;
  const regular = regla.regular?.promedioMin;
  return {
    estructura: {
      partes: partes.map(p => ({ id: p.id, nombre: p.nombre, peso: p.peso })),
      ...(mismoMin ? { minimoParte: partes[0]!.min } : {}),
      ...(promocion !== undefined && regular !== undefined ? { referencias: { promocion, regular } } : {}),
    },
    evaluaciones: partes.flatMap((p, i) =>
      p.componentes?.length
        ? p.componentes.map(c => ({ nombre: c.nombre, tipo: 'otra' as const, parte: i, peso: c.peso }))
        : [{ nombre: p.nombre, tipo: 'otra' as const, parte: i }]),
  };
}

/**
 * La estructura que ofrece «Usar la estructura de la cátedra»: la de una regla por partes, o para una regla por puntos
 * una sola parte «Puntos» donde cada nota lleva sus puntos como porcentaje. null si la regla no la necesita.
 */
export function estructuraDeCatedra(regla: ReglaCursada): { estructura: EstructuraCursada; evaluaciones: SistemaNotas['evaluaciones'] } | null {
  if (regla.tipo === 'puntos' && regla.puntosTotal) {
    return { estructura: { partes: [{ id: PARTE_PUNTOS, nombre: 'Puntos', peso: 1 }], sinMinimo: true }, evaluaciones: [] };
  }
  return estructuraDeRegla(regla);
}

function fracciones(items: Evaluacion[], nombre: string, esPuntos = false): { f: number[]; aviso?: string } {
  const iguales = items.map(() => 1 / items.length);
  const conPeso = items.filter(e => e.peso !== undefined).length;
  if (conPeso === 0) return { f: iguales };
  if (conPeso < items.length) return { f: iguales, aviso: `En «${nombre}» poné porcentaje en todas o en ninguna.` };
  const suma = items.reduce((s, e) => s + e.peso!, 0);
  // En una parte de puntos cada peso es un porcentaje del total y las evaluaciones se cargan de a poco: menos de 100 es lo esperable
  if (esPuntos && suma <= 100 + 0.01) return { f: items.map(e => e.peso! / 100) };
  const f = items.map(e => e.peso! / suma);
  return Math.abs(suma - 100) > 0.01 ? { f, aviso: `Los porcentajes de «${nombre}» suman ${formatearNota(suma)} %, no 100.` } : { f };
}

/** La nota de cada parte. `catedra`: todas las partes de la regla pesan y necesitan una nota obligatoria. */
function armarPartes(evaluaciones: Evaluacion[], partes: ParteCursada[], minimoParte: number, catedra: boolean): ParteArmada[] {
  // Un recuperatorio que apunta a otra evaluación existente no es un ítem aparte: ocupa su lugar
  const reemplazos = new Map<string, Evaluacion>();
  const sonReemplazo = new Set<string>();
  const pendientes = new Map<string, Evaluacion>();
  for (const e of evaluaciones) {
    const otra = reemplazaA(e, evaluaciones);
    if (!otra) continue;
    sonReemplazo.add(e.id);
    if (cargada(e)) reemplazos.set(otra, e);
    else pendientes.set(otra, e);
  }
  const propias = evaluaciones.filter(e => !sonReemplazo.has(e.id));

  const armadas: ParteArmada[] = partes.map(parte => {
    const suyas = propias.filter(e => e.parte === parte.id);
    const obligatorias = suyas.filter(e => !e.conceptual && !e.opcional);
    const { f, aviso } = fracciones(obligatorias, parte.nombre, parte.id === PARTE_PUNTOS);
    const items: ItemParte[] = suyas.map(e => {
      const r = reemplazos.get(e.id);
      const sinNota = r ? undefined : pendientes.get(e.id);
      return { evaluacion: e, ...(r ? { reemplazo: r } : {}), ...(sinNota ? { pendiente: sinNota } : {}), nota: r ? r.nota : e.nota, fraccion: f[obligatorias.indexOf(e)] ?? 0 };
    });
    const propios = items.filter(i => obligatorias.includes(i.evaluacion));
    const cuantas = Math.min(parte.mejores ?? obligatorias.length, obligatorias.length);
    if (cuantas < obligatorias.length) {
      // Las mejores N. A igual nota cuenta primero la que no tiene mínimo propio: así «cada nota» no se afloja
      const elegidas = new Set(propios.filter(i => i.nota !== null)
        .toSorted((a, b) => b.nota! - a.nota! || Number(a.evaluacion.minimo !== undefined) - Number(b.evaluacion.minimo !== undefined))
        .slice(0, cuantas));
      for (const i of propios) {
        i.fraccion = i.nota === null || elegidas.has(i) ? 1 / cuantas : 0;
        if (!i.fraccion) i.noCuenta = { cuenta: false, motivo: 'mejores', mejores: parte.mejores! };
      }
    }
    for (const i of items) if (i.evaluacion.conceptual) i.noCuenta = { cuenta: false, motivo: 'conceptual' };

    // Las opcionales suman aparte de los 100, solo si suben el promedio
    const conPorcentaje = obligatorias.some(e => e.peso !== undefined);
    const sumaPesos = parte.id === PARTE_PUNTOS ? 100 : obligatorias.reduce((s, e) => s + (e.peso ?? 0), 0);
    const opcionales = items.filter(i => i.evaluacion.opcional && !i.evaluacion.conceptual);
    for (const i of opcionales) {
      const peso = i.evaluacion.peso;
      i.fraccion = conPorcentaje || parte.id === PARTE_PUNTOS ? (peso ?? 0) / sumaPesos : cuantas ? 1 / cuantas : (peso ?? 100) / 100;
      if (i.nota === null) i.noCuenta = { cuenta: false, motivo: 'sin-nota' };
      else if (!i.fraccion) i.noCuenta = { cuenta: false, motivo: 'sin-porcentaje' };
    }
    if (opcionales.length) {
      const base = propios.filter(i => i.nota !== null);
      const mejor = mejorPromedio(
        base.reduce((s, i) => s + i.fraccion * i.nota!, 0),
        base.reduce((s, i) => s + i.fraccion, 0),
        opcionales.filter(i => !i.noCuenta).map(i => ({ clave: i, nota: i.nota!, peso: i.fraccion })),
      );
      const total = (obligatorias.length ? 1 : 0) + [...mejor.cuentan].reduce((s, i) => s + i.fraccion, 0);
      for (const i of opcionales) {
        if (!i.noCuenta && !mejor.cuentan.has(i)) i.noCuenta = { cuenta: false, motivo: 'opcional' };
        if (i.noCuenta) i.fraccion = 0;
      }
      if (total) for (const i of items) i.fraccion /= total;
    }

    const cargado = items.filter(i => i.nota !== null && !i.noCuenta);
    const peso = cargado.reduce((s, i) => s + i.fraccion, 0);
    const nota = cargado.length ? cargado.reduce((s, i) => s + i.fraccion * i.nota!, 0) / peso : null;
    const pesa = catedra || suyas.length === 0 || obligatorias.length > 0;
    const completa = obligatorias.length
      ? propios.filter(i => i.nota !== null).length >= cuantas
      : !catedra && suyas.length > 0 && suyas.every(e => e.opcional || cargada(reemplazos.get(e.id) ?? e));
    // Entran las mejores: una baja no es definitiva mientras lo que falta la pueda desplazar
    const mejorable = cuantas < obligatorias.length && propios.some(i => i.nota === null)
      && propios.map(i => i.nota ?? 10).toSorted((a, b) => b - a).slice(0, cuantas).reduce((s, n) => s + n, 0) / cuantas >= minimoParte - EPS;
    const estado = !completa || aviso || nota === null ? 'pendiente' : nota >= minimoParte - EPS ? 'aprobada' : mejorable ? 'pendiente' : 'desaprobada';
    return { parte, fraccion: 0, items, nota, completa, estado, pesa, ...(aviso ? { aviso } : {}) };
  });

  const sumaPartes = armadas.reduce((s, p) => s + (p.pesa ? p.parte.peso : 0), 0);
  for (const p of armadas) if (p.pesa) p.fraccion = p.parte.peso / sumaPartes;
  // Una parte hecha solo de opcionales entra entera, y solo si sube el promedio
  const sueltas = armadas.filter(p => !p.pesa && p.nota !== null);
  if (sueltas.length) {
    const cargado = armadas.flatMap(p => (p.pesa ? p.items.filter(i => i.nota !== null && !i.noCuenta).map(i => ({ w: p.fraccion * i.fraccion, n: i.nota! })) : []));
    const mejor = mejorPromedio(
      cargado.reduce((s, x) => s + x.w * x.n, 0),
      cargado.reduce((s, x) => s + x.w, 0),
      sueltas.map(p => ({ clave: p, nota: p.nota!, peso: p.parte.peso / (sumaPartes || p.parte.peso) })),
    );
    const total = (sumaPartes ? 1 : 0) + [...mejor.cuentan].reduce((s, p) => s + p.parte.peso / (sumaPartes || p.parte.peso), 0);
    for (const p of armadas) {
      if (mejor.cuentan.has(p)) p.fraccion = p.parte.peso / (sumaPartes || p.parte.peso);
      else if (sueltas.includes(p)) for (const i of p.items) i.noCuenta ??= { cuenta: false, motivo: 'opcional' };
      p.fraccion /= total || 1;
    }
  }
  return armadas;
}

/** Las partes armadas, sin veredicto: para saber qué cuenta. */
export function partesDe(c: Pick<Cursada, 'evaluaciones' | 'estructura'>): Pick<CalculoEstructura, 'partes' | 'sinParte'> {
  const evaluaciones = c.evaluaciones ?? [];
  const partes = c.estructura?.partes ?? [];
  const ids = new Set(partes.map(p => p.id));
  return {
    partes: armarPartes(evaluaciones, partes, 0, false),
    sinParte: evaluaciones.filter(e => !reemplazaA(e, evaluaciones) && (!e.parte || !ids.has(e.parte))),
  };
}

/** Suma ponderada de lo que cuenta y cuánto pesa. */
function sumaDe(partes: ParteCalculada[]): { suma: number; peso: number } {
  let suma = 0;
  let peso = 0;
  for (const p of partes) {
    for (const i of p.items) {
      if (i.nota === null) continue;
      const w = p.fraccion * i.fraccion;
      suma += w * i.nota;
      peso += w;
    }
  }
  return { suma, peso };
}

/** Las obligatorias con nota que todavía faltan, puestas en `nota`. */
function completarCon(evaluaciones: Evaluacion[], nota: number): Evaluacion[] {
  const faltan = new Set(efectivas(evaluaciones).filter(x => !x.e.conceptual && !x.e.opcional && faltaCargar(x)).map(x => x.e.id));
  return evaluaciones.map(e => (faltan.has(e.id) ? { ...e, nota } : e));
}

export function calcular(c: Pick<Cursada, 'evaluaciones' | 'estructura'>, umbrales: Umbrales, criterio?: CriterioAprobacion | null, opciones: { catedra?: boolean } = {}): CalculoEstructura {
  const evaluaciones = c.evaluaciones ?? [];
  const partes = c.estructura?.partes ?? [];
  const minimoParte = c.estructura?.sinMinimo ? 0 : (c.estructura?.minimoParte ?? MINIMO_PARTE_GENERAL);
  const nuevas = usaOpciones(c);
  const armar = (lista: Evaluacion[]) => armarPartes(lista, partes, minimoParte, !!opciones.catedra);
  let calculadas = armar(evaluaciones);
  // Una parte que una opcional vacía todavía puede salvar no está desaprobada
  if (nuevas && opcionalesVacias(evaluaciones).length) {
    const conDiez = armar(conOpcionalesEn(evaluaciones, 10));
    calculadas = calculadas.map((p, i) => (p.estado === 'desaprobada' && conDiez[i]!.estado !== 'desaprobada' ? { ...p, estado: 'pendiente' } : p));
  }
  // Lo que está sin parte no entra en la cuenta, así que no sirve para decir que ya cumple
  const obligatoria = nuevas && (calculadas.some(p => p.items.some(i => !i.evaluacion.opcional && !i.evaluacion.conceptual && i.nota !== null))
    || hayObligatoriaCargada(evaluaciones.filter(e => e.conceptual)));
  const idsPartes = new Set(partes.map(p => p.id));

  const { suma, peso: pesoCargado } = sumaDe(calculadas);
  const total = pesoCargado > 0 ? suma / pesoCargado : null;
  const pesan = (lista: ParteArmada[]) => lista.filter(p => p.pesa);
  /** Con 10 en todo lo que falta (también en lo que todavía no está en la lista): lo mejor a lo que se llega. */
  const tope = nuevas ? armar(completarCon(evaluaciones, 10)) : null;
  const conTodo = (nota: number, lista: ParteArmada[]) => {
    const s = sumaDe(lista);
    return s.suma + nota * Math.max(0, 1 - s.peso);
  };

  /** Las notas que cuentan y no llegan a «cada nota». Las que tienen mínimo propio para ese nivel van por el suyo. */
  const bajasDe = (lista: ParteArmada[], cada: number, nivel: Nivel) => lista.flatMap(p => p.items)
    .filter(i => i.nota !== null && !i.noCuenta && !i.evaluacion.opcional && !(i.evaluacion.minimo !== undefined && aplica(i.evaluacion.frena, nivel)) && i.nota < cada - EPS);

  const nivel = (cual: Nivel, general: number, condicion?: CondicionNotas): ResultadoNivel => {
    // Sin criterio propio se pide ese promedio; con criterio, lo que diga: cada nota, el promedio o las dos
    const minimo = condicion ? condicion.promedioMin : general;
    const cada = condicion?.cadaInstanciaMin;
    const avisos = calculadas.flatMap(p => (p.aviso ? [p.aviso] : []));
    if (avisos.length) return { estado: 'pendiente', detalles: avisos };
    const detalles: string[] = [];
    let estado: EstadoCondicion = 'pendiente';
    const flojas = calculadas.filter(p => p.pesa && p.estado === 'desaprobada');
    // Con opciones nuevas, «desaprobada» o «baja» puede no ser definitivo (entran las mejores): se mira con 10 en lo que falta
    const sinVuelta = tope ? pesan(tope).filter(p => p.nota !== null && p.completa && p.nota < minimoParte - EPS) : flojas;
    for (const p of flojas) detalles.push(`«${p.parte.nombre}» (${formatearContra(p.nota!, minimoParte)}) no llega a ${formatearNota(minimoParte)}. Mirá si la cátedra te deja recuperarla.`);
    const bajas = cada === undefined ? [] : bajasDe(calculadas, cada, cual);
    if (bajas.length) detalles.push(`Se pide ${formatearNota(cada!)} o más en cada nota: ${bajas.map(i => `${i.evaluacion.nombre} (${formatearNota(i.nota!)})`).join(', ')} no llega.`);
    const mal = flojas.length > 0 || bajas.length > 0;
    // Con «mejores», una que falta puede desplazar a una eximida por su mínimo y no llegar: todavía no está
    const enRiesgo = !!tope && cada !== undefined && bajasDe(armar(completarCon(evaluaciones, cada - 0.01)), cada, cual).length > 0;
    const definitivo = tope ? sinVuelta.length > 0 || (cada !== undefined && bajasDe(tope, cada, cual).length > 0) : mal;

    const pendiente = Math.max(0, 1 - pesoCargado);
    const completo = tope && !pesan(calculadas).length
      ? minimo === undefined
      : pendiente < EPS && pesan(calculadas).every(p => p.completa);
    if (minimo === undefined) {
      if (!mal) detalles.push(completo ? `Todas las notas llegan a ${formatearNota(cada!)}.` : `Hasta ahora todas llegan a ${formatearNota(cada!)}.`);
      estado = definitivo ? 'no-cumple' : completo && !mal && !enRiesgo ? 'cumple' : 'pendiente';
    } else if (tope) {
      const posible = conTodo(10, tope) >= minimo - EPS;
      if (completo) {
        detalles.push(`Promedio ${formatearContra(suma, minimo)}; se pide ${formatearNota(minimo)} o más.`);
      } else if (!posible) {
        detalles.push(`Para ${formatearNota(minimo)} de promedio ya no alcanza ni con 10 en lo que falta.`);
      } else {
        const necesario = menorNota(y => conTodo(y, armar(completarCon(evaluaciones, y))) >= minimo - EPS);
        detalles.push(necesario <= 1
          ? `Con lo cargado, el promedio de ${formatearNota(minimo)} ya está encaminado.`
          : `Para ${formatearNota(minimo)} de promedio necesitás ${formatearNota(necesario)} en lo que falta.`);
      }
      const llega = completo && suma >= minimo - EPS && !mal && !enRiesgo && pesan(calculadas).every(p => p.estado === 'aprobada');
      estado = definitivo || !posible ? 'no-cumple' : llega ? 'cumple' : 'pendiente';
    } else if (pendiente < EPS) {
      const alcanza = suma >= minimo - EPS;
      detalles.push(`Promedio ${formatearContra(suma, minimo)}; se pide ${formatearNota(minimo)} o más.`);
      estado = alcanza && !mal && calculadas.every(p => p.estado === 'aprobada') ? 'cumple' : 'no-cumple';
    } else {
      const necesario = (minimo - suma) / pendiente;
      if (necesario > 10 + EPS) {
        detalles.push(`Para ${formatearNota(minimo)} de promedio ya no alcanza ni con 10 en lo que falta.`);
        estado = 'no-cumple';
      } else if (necesario <= 1) {
        detalles.push(`Con lo cargado, el promedio de ${formatearNota(minimo)} ya está encaminado.`);
      } else {
        detalles.push(`Para ${formatearNota(minimo)} de promedio necesitás ${formatearNota(Math.ceil((necesario - EPS) * 100) / 100)} en lo que falta.`);
      }
      if (mal) estado = 'no-cumple';
    }
    return ajustar(exigir({ estado, detalles }, evaluaciones, cual), evaluaciones, obligatoria,
      llenas => calcular({ ...c, evaluaciones: llenas }, umbrales, criterio, opciones)[cual],
      e => !!e.parte && idsPartes.has(e.parte))!;
  };

  return {
    partes: calculadas.map(({ pesa: _, ...p }) => p),
    sinParte: evaluaciones.filter(e => !reemplazaA(e, evaluaciones) && (!e.parte || !idsPartes.has(e.parte))),
    total,
    minimoParte,
    minimoSinConfirmar: c.estructura?.minimoParte === undefined,
    promocion: nivel('promocion', umbrales.promocion, criterio?.promocion),
    regular: nivel('regular', umbrales.regular, criterio?.regular),
  };
}

/** La menor nota con dos decimales que cumple algo que mejora con la nota (11 si ni 10 alcanza). */
export function menorNota(cumple: (nota: number) => boolean): number {
  let a = 100;
  let b = 1001;
  while (a < b) {
    const m = Math.floor((a + b) / 2);
    if (cumple(m / 100)) b = m;
    else a = m + 1;
  }
  return Math.min(a / 100, 11);
}
