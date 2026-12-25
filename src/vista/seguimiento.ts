// Cómo viene una cursada: las notas cargadas, el promedio y la mínima, contra unas referencias que fija el usuario.
//
// Es un resumen de hechos, NO una promesa: no dice "vas a promocionar". Las reglas de cada cátedra son muy distintas
// (hay promedios, mínimos por instancia, porcentajes, recuperatorios que mantienen o hacen perder la promoción), así que
// el valor por defecto (8 / 6, o 7 / 6 en las materias
// básicas) se muestra siempre como "sin confirmar" hasta que el usuario lo ajusta.

import { calcular, formatearContra, formatearTotal, menorNota, partesDe } from './estructura.ts';
import { ajustar, aplica, cargada, efectivas, exigir, hayObligatoriaCargada, mejorPromedio, PARTE_PUNTOS, reemplazaA, usaOpciones, type Conteo, type Nivel } from './opciones.ts';
import type { CriterioAprobacion, CondicionNotas, CondicionRegla, Cursada, Evaluacion, Id, ReglaCursada, Umbrales } from '../motor/tipos.ts';

export const UMBRALES_GENERALES: Umbrales = { promocion: 8, regular: 6 };
export const UMBRALES_BASICAS: Umbrales = { promocion: 7, regular: 6 };

/** Las materias comunes a todas las ingenierías, con los ids de cada plan. Va una por una: un prefijo tomaría de más. */
const BASICAS = new Set<Id>([
  'analisis-matematico-1', 'analisis-matematico-2', 'analisis-matematico-i', 'analisis-matematico-ii',
  'algebra-geometria-analitica', 'algebra-y-geometria-analitica', 'algebra-general-y-geometria-analitica',
  'fisica-1', 'fisica-2', 'fisica-i', 'fisica-ii',
  'quimica', 'quimica-general',
]);

export type NivelNota = 'promocion' | 'regular' | 'debajo' | 'pendiente';

export interface FilaEvaluacion {
  evaluacion: Evaluacion;
  /** false si un recuperatorio con nota la reemplazó. */
  vigente: boolean;
  reemplazadaPor?: Evaluacion;
  nivel: NivelNota;
}

export interface Seguimiento {
  filas: FilaEvaluacion[];
  /** Evaluaciones vigentes con nota. */
  conNota: number;
  /** Evaluaciones vigentes sin nota todavía. */
  pendientes: Evaluacion[];
  promedio: number | null;
  /** El promedio redondeado al entero más próximo, como pide la Ord. 1549 para la nota de aprobación directa. */
  promedioRedondeado: number | null;
  minima: { nota: number; nombre: string } | null;
  umbrales: Umbrales;
  /** Qué se pide exactamente, o null si todavía no se sabe. */
  criterio: CriterioAprobacion | null;
  /** true si el usuario fijó los umbrales; si no, son los de la planificación o el valor por defecto sin confirmar. */
  umbralesPropios: boolean;
  /** De dónde salen las referencias: el usuario, la planificación de la cátedra o el valor por defecto de las básicas o del resto (sin confirmar). */
  origenUmbrales: 'usuario' | 'plantilla' | 'planificacion' | 'basicas' | 'general';
  enPromocion: number;
  enRegular: number;
  debajo: Evaluacion[];
}

/** Por evaluación: si cuenta en el promedio y, si no, por qué. */
export function conteoDe(c: Pick<Cursada, 'evaluaciones' | 'estructura'>): Map<Id, Conteo> {
  const evaluaciones = c.evaluaciones ?? [];
  const r = new Map<Id, Conteo>(evaluaciones.map(e => [e.id, e.conceptual ? { cuenta: false, motivo: 'conceptual' } : { cuenta: true }]));
  const reemplazada = (original: Evaluacion, recu: Evaluacion, conteo: Conteo) => {
    r.set(recu.id, conteo);
    r.set(original.id, { cuenta: false, motivo: 'reemplazada' });
  };
  if (c.estructura) {
    const calculo = partesDe(c);
    for (const p of calculo.partes) {
      for (const i of p.items) {
        const conteo: Conteo = i.noCuenta ?? (!p.fraccion && i.nota !== null ? { cuenta: false, motivo: 'opcional' } : { cuenta: true });
        if (i.reemplazo) reemplazada(i.evaluacion, i.reemplazo, conteo);
        else r.set(i.evaluacion.id, conteo);
      }
    }
    for (const e of calculo.sinParte) r.set(e.id, { cuenta: false, motivo: e.conceptual ? 'conceptual' : 'sin-parte' });
    return r;
  }
  const notas = efectivas(evaluaciones).filter(x => !x.e.conceptual);
  const obligatorias = notas.filter(x => !x.e.opcional && x.nota !== null);
  const opcionales = notas.filter(x => x.e.opcional && x.nota !== null);
  const { cuentan } = mejorPromedio(obligatorias.reduce((s, x) => s + x.nota!, 0), obligatorias.length, opcionales.map(x => ({ clave: x, nota: x.nota!, peso: 1 })));
  for (const x of notas) {
    const conteo: Conteo = !x.e.opcional ? { cuenta: true } : x.nota === null ? { cuenta: false, motivo: 'sin-nota' } : cuentan.has(x) ? { cuenta: true } : { cuenta: false, motivo: 'opcional' };
    if (x.recu) reemplazada(x.e, x.recu, conteo);
    else r.set(x.e.id, conteo);
  }
  return r;
}

export function nivelDe(nota: number | null, u: Umbrales): NivelNota {
  if (nota === null) return 'pendiente';
  return nota >= u.promocion ? 'promocion' : nota >= u.regular ? 'regular' : 'debajo';
}

/** Las notas de referencia que salen de la regla de la cátedra (las que se usan para colorear), o null si no las define. */
export function umbralesDeRegla(regla: ReglaCursada | undefined): Umbrales | null {
  if (!regla || (regla.tipo !== 'notas' && regla.tipo !== 'partes')) return null;
  const promocion = regla.promocion?.promedioMin ?? regla.promocion?.cadaInstanciaMin;
  const regular = regla.regular?.promedioMin ?? regla.regular?.cadaInstanciaMin;
  return promocion !== undefined && regular !== undefined ? { promocion, regular } : null;
}

/** `materiaId` decide el valor por defecto cuando no hay nada más: sin él, vale el general. */
export function seguimientoCursada(c: Pick<Cursada, 'evaluaciones' | 'umbrales' | 'estructura' | 'criterio'>, regla?: ReglaCursada, materiaId: Id | undefined = regla?.materiaId): Seguimiento {
  const evaluaciones = c.evaluaciones ?? [];
  const deRegla = umbralesDeRegla(regla);
  const dePlantilla = c.estructura?.referencias;
  const basica = materiaId !== undefined && BASICAS.has(materiaId);
  const umbrales = c.umbrales ?? dePlantilla ?? deRegla ?? (basica ? UMBRALES_BASICAS : UMBRALES_GENERALES);
  // De dónde salen las condiciones; sin ninguna fuente, la app pregunta en lugar de suponer
  const porPromedio = (u: Umbrales): CriterioAprobacion => ({ promocion: { promedioMin: u.promocion }, regular: { promedioMin: u.regular } });
  const criterio: CriterioAprobacion | null = c.criterio
    // Con partes propias se calcula por promedio mientras no diga otra cosa: se muestra eso, no la regla transcripta
    ?? (c.estructura ? porPromedio(umbrales) : null)
    ?? (c.umbrales ? null : dePlantilla ? { promocion: { promedioMin: dePlantilla.promocion }, regular: { promedioMin: dePlantilla.regular } } : null)
    ?? (!c.umbrales && regla?.tipo === 'notas' && regla.promocion && regla.regular
      ? { promocion: regla.promocion, regular: regla.regular, ...(regla.instancias ? { instancias: regla.instancias } : {}) }
      : null);

  // Un recuperatorio con nota reemplaza a la evaluación que el usuario indicó
  const reemplazo = new Map<string, Evaluacion>();
  for (const e of evaluaciones) {
    const otra = reemplazaA(e, evaluaciones);
    if (otra && cargada(e)) reemplazo.set(otra, e);
  }
  const filas: FilaEvaluacion[] = evaluaciones.map(e => ({
    evaluacion: e,
    vigente: !reemplazo.has(e.id),
    ...(reemplazo.has(e.id) ? { reemplazadaPor: reemplazo.get(e.id)! } : {}),
    nivel: nivelDe(e.nota, umbrales),
  }));

  const vigentes = filas.filter(f => f.vigente).map(f => f.evaluacion);
  // Con opciones nuevas, lo que no cuenta (descartada, opcional que baja) no entra en las cuentas
  const conteo = usaOpciones(c) ? conteoDe(c) : null;
  const conNota = vigentes.filter(e => e.nota !== null && conteo?.get(e.id)?.cuenta !== false);
  const suma = conNota.reduce((s, e) => s + e.nota!, 0);
  const promedio = conNota.length ? Math.round((suma / conNota.length) * 100) / 100 : null;
  const peor = conNota.reduce<Evaluacion | null>((m, e) => (m === null || e.nota! < m.nota! ? e : m), null);

  return {
    filas,
    conNota: conNota.length,
    pendientes: vigentes.filter(e => !cargada(e) && !e.opcional),
    promedio,
    promedioRedondeado: promedio === null ? null : Math.round(promedio),
    minima: peor ? { nota: peor.nota!, nombre: peor.nombre } : null,
    umbrales,
    criterio,
    umbralesPropios: c.umbrales !== undefined,
    origenUmbrales: c.umbrales !== undefined ? 'usuario' : dePlantilla ? 'plantilla' : deRegla ? 'planificacion' : basica ? 'basicas' : 'general',
    enPromocion: conNota.filter(e => e.nota! >= umbrales.promocion).length,
    enRegular: conNota.filter(e => e.nota! >= umbrales.regular).length,
    debajo: conNota.filter(e => e.nota! < umbrales.regular && !e.opcional),
  };
}

/** Un número con coma y hasta 2 decimales: 7,67 · 8. */
export function formatearNota(n: number): string {
  return n.toLocaleString('es-AR', { maximumFractionDigits: 2 });
}

/** Una frase para la lista de materias: "Promedio 7,5 (2 notas)". null si no hay notas. */
export function resumenCorto(c: Pick<Cursada, 'evaluaciones' | 'umbrales' | 'estructura' | 'criterio'> | undefined, materiaId?: Id): string | null {
  if (!c?.evaluaciones?.length) return null;
  // Con estructura propia vale su promedio ponderado: no se muestra además el simple
  if (c.estructura) {
    const { umbrales } = seguimientoCursada(c, undefined, materiaId);
    const { total } = calcular(c, umbrales);
    return total === null ? null : `Con lo cargado ${formatearTotal(total, umbrales)}`;
  }
  const s = seguimientoCursada(c, undefined, materiaId);
  if (s.promedio === null) return s.pendientes.length ? `${s.pendientes.length} ${s.pendientes.some(e => e.conceptual) ? 'sin cargar' : 'sin nota'}` : null;
  return `Promedio ${formatearNota(s.promedio)} (${s.conNota} ${s.conNota === 1 ? 'nota' : 'notas'})`;
}

// ---------------------------------------------------------------------------------------------------------------
// «Qué te falta»: compara las notas con la regla de la cátedra. Cada condición puede estar cumplida, incumplida o
// pendiente (todavía no hay notas suficientes para saberlo). Solo habla de las notas: la asistencia, los laboratorios y
// demás se devuelven aparte como «dependen de vos», porque la app no los conoce. Nunca dice «vas a promocionar».

export type EstadoCondicion = 'cumple' | 'no-cumple' | 'pendiente';

export interface ResultadoNivel {
  estado: EstadoCondicion;
  /** Una frase por cada cosa que se evaluó, en lenguaje natural. */
  detalles: string[];
}

export interface QueFalta {
  /** false si la regla es de texto: no se calcula y solo se muestra. */
  calculable: boolean;
  promocion?: ResultadoNivel;
  regular?: ResultadoNivel;
  dependeDeVos: string[];
}

const cumpleMin = (nota: number, min: number, estricto = false) => (estricto ? nota > min : nota >= min);
const textoMin = (min: number, estricto = false) => (estricto ? `más de ${formatearNota(min)}` : `${formatearNota(min)} o más`);

function evaluarCondicion(c: CondicionNotas, s: Seguimiento, total: number | null): ResultadoNivel {
  const vigentes = s.filas.filter(f => f.vigente && f.evaluacion.nota !== null).map(f => f.evaluacion);
  if (vigentes.length === 0) {
    const pide = [c.cadaInstanciaMin !== undefined ? `${textoMin(c.cadaInstanciaMin, c.estricto)} en cada instancia` : '', c.promedioMin !== undefined ? `promedio de ${textoMin(c.promedioMin, c.estricto)}` : ''].filter(Boolean).join(' y ');
    return { estado: 'pendiente', detalles: [`Se pide ${pide}. Todavía no cargaste notas.`] };
  }
  const faltan = total === null ? null : Math.max(0, total - vigentes.length);
  const detalles: string[] = [];
  const estados: EstadoCondicion[] = [];

  if (c.cadaInstanciaMin !== undefined) {
    const bajas = vigentes.filter(e => !cumpleMin(e.nota!, c.cadaInstanciaMin!, c.estricto));
    if (bajas.length) {
      estados.push('no-cumple');
      detalles.push(`Se pide ${textoMin(c.cadaInstanciaMin, c.estricto)} en cada instancia: ${bajas.map(e => `${e.nombre} (${formatearNota(e.nota!)})`).join(', ')} no llega. Mirá si la cátedra te deja recuperarla.`);
    } else if (faltan === 0) {
      estados.push('cumple');
      detalles.push(`Las ${vigentes.length} instancias cargadas llegan a ${textoMin(c.cadaInstanciaMin, c.estricto)}.`);
    } else {
      estados.push('pendiente');
      detalles.push(faltan === null ? `Hasta ahora todas llegan a ${textoMin(c.cadaInstanciaMin, c.estricto)}; no sé cuántas instancias faltan.` : `Hasta ahora todas llegan a ${textoMin(c.cadaInstanciaMin, c.estricto)}; te ${faltan === 1 ? 'falta 1 instancia' : `faltan ${faltan} instancias`}.`);
    }
  }

  if (c.promedioMin !== undefined) {
    const suma = vigentes.reduce((a, e) => a + e.nota!, 0);
    const promedio = suma / vigentes.length;
    if (faltan === 0) {
      const ok = cumpleMin(promedio, c.promedioMin, c.estricto);
      estados.push(ok ? 'cumple' : 'no-cumple');
      detalles.push(`Promedio ${formatearNota(promedio)}; se pide ${textoMin(c.promedioMin, c.estricto)}.`);
    } else if (faltan === null) {
      estados.push('pendiente');
      detalles.push(`Promedio hasta ahora ${formatearNota(promedio)}; se pide ${textoMin(c.promedioMin, c.estricto)}.`);
    } else {
      const necesario = (c.promedioMin * total! - suma) / faltan;
      if (necesario > 10 || (c.estricto && necesario >= 10)) {
        estados.push('no-cumple');
        detalles.push(`Para un promedio de ${textoMin(c.promedioMin, c.estricto)} ya no alcanza ni con 10 en lo que falta.`);
      } else {
        estados.push('pendiente');
        detalles.push(necesario <= 1 ? `Con lo cargado el promedio de ${textoMin(c.promedioMin, c.estricto)} ya está encaminado.` : `Para un promedio de ${textoMin(c.promedioMin, c.estricto)} necesitás ${c.estricto ? 'más de ' : 'al menos '}${formatearNota(Math.ceil(necesario * 100) / 100)} en ${faltan === 1 ? 'la instancia que falta' : `las ${faltan} que faltan, en promedio`}.`);
      }
    }
  }

  const estado: EstadoCondicion = estados.includes('no-cumple') ? 'no-cumple' : estados.every(e => e === 'cumple') ? 'cumple' : 'pendiente';
  return { estado, detalles };
}

const llega = (nota: number, min: number, estricto = false) => (estricto ? nota > min + EPS : nota >= min - EPS);

/**
 * `evaluarCondicion` con las opciones nuevas: las de aprobado o desaprobado no son instancias, una opcional entra solo
 * si sube el promedio y no ocupa el lugar de una obligatoria, y con `propio` el mínimo de una nota reemplaza a «cada nota».
 */
function evaluarConOpciones(c: CondicionNotas, s: Seguimiento, total: number | null, propio: Nivel | null): ResultadoNivel {
  const notas = efectivas(s.filas.map(f => f.evaluacion)).filter(x => !x.e.conceptual);
  const vigentes = notas.filter(x => !x.e.opcional && x.nota !== null);
  const opcionales = notas.filter(x => x.e.opcional && x.nota !== null).map(x => ({ clave: x, nota: x.nota!, peso: 1 })).toSorted((a, b) => b.nota - a.nota);
  if (vigentes.length === 0) {
    const pide = [c.cadaInstanciaMin !== undefined ? `${textoMin(c.cadaInstanciaMin, c.estricto)} en cada instancia` : '', c.promedioMin !== undefined ? `promedio de ${textoMin(c.promedioMin, c.estricto)}` : ''].filter(Boolean).join(' y ');
    return { estado: 'pendiente', detalles: [`Se pide ${pide}. Todavía no cargaste notas.`] };
  }
  const faltan = total === null ? null : Math.max(0, total - vigentes.length);
  const detalles: string[] = [];
  const estados: EstadoCondicion[] = [];

  if (c.cadaInstanciaMin !== undefined) {
    const min = c.cadaInstanciaMin;
    const bajas = vigentes.filter(x => !(propio && x.e.minimo !== undefined && aplica(x.e.frena, propio)) && !llega(x.nota!, min, c.estricto));
    if (bajas.length) {
      estados.push('no-cumple');
      detalles.push(`Se pide ${textoMin(min, c.estricto)} en cada instancia: ${bajas.map(x => `${x.e.nombre} (${formatearNota(x.nota!)})`).join(', ')} no llega. Mirá si la cátedra te deja recuperarla.`);
    } else {
      estados.push(faltan === 0 ? 'cumple' : 'pendiente');
      detalles.push(faltan === 0 ? `Las ${vigentes.length} instancias cargadas llegan a ${textoMin(min, c.estricto)}.` : `Hasta ahora todas llegan a ${textoMin(min, c.estricto)}.`);
    }
  }

  if (c.promedioMin !== undefined) {
    const min = c.promedioMin;
    let suma = vigentes.reduce((a, x) => a + x.nota!, 0);
    let cuantas = vigentes.length;
    const mejor = mejorPromedio(suma, cuantas, opcionales);
    const promedio = mejor.suma / mejor.peso;
    if (faltan === 0) {
      estados.push(llega(promedio, min, c.estricto) ? 'cumple' : 'no-cumple');
      detalles.push(`Promedio ${formatearContra(promedio, min)}; se pide ${textoMin(min, c.estricto)}.`);
    } else if (faltan === null) {
      estados.push('pendiente');
      detalles.push(`Promedio hasta ahora ${formatearNota(promedio)}; se pide ${textoMin(min, c.estricto)}.`);
    } else {
      // La menor nota en lo que falta, contando la cantidad de opcionales que más convenga
      let necesario = (min * (cuantas + faltan) - suma) / faltan;
      for (const o of opcionales) {
        suma += o.nota;
        cuantas++;
        necesario = Math.min(necesario, (min * (cuantas + faltan) - suma) / faltan);
      }
      if (necesario > 10 + EPS || (c.estricto && necesario >= 10 - EPS)) {
        estados.push('no-cumple');
        detalles.push(`Para un promedio de ${textoMin(min, c.estricto)} ya no alcanza ni con 10 en lo que falta.`);
      } else {
        estados.push('pendiente');
        detalles.push(necesario <= 1 ? `Con lo cargado el promedio de ${textoMin(min, c.estricto)} ya está encaminado.` : `Para un promedio de ${textoMin(min, c.estricto)} necesitás ${c.estricto ? 'más de ' : 'al menos '}${formatearNota(Math.ceil((necesario - EPS) * 100) / 100)} en ${faltan === 1 ? 'la instancia que falta' : `las ${faltan} que faltan, en promedio`}.`);
      }
    }
  }

  const estado: EstadoCondicion = estados.includes('no-cumple') ? 'no-cumple' : estados.every(e => e === 'cumple') ? 'cumple' : 'pendiente';
  return { estado, detalles };
}

/** Las notas de una condición, con o sin las opciones nuevas. `propio`: el nivel, si la condición la puso el alumno. */
function condicionDe(c: CondicionNotas, s: Seguimiento, total: number | null, propio: Nivel | null): ResultadoNivel {
  return usaOpciones({ evaluaciones: s.filas.map(f => f.evaluacion) }) ? evaluarConOpciones(c, s, total, propio) : evaluarCondicion(c, s, total);
}

/** El mismo seguimiento con otras notas en las mismas evaluaciones. */
function conEvaluaciones(s: Seguimiento, evaluaciones: Evaluacion[]): Seguimiento {
  return { ...s, filas: s.filas.map((f, i) => ({ ...f, evaluacion: evaluaciones[i]! })) };
}

/** Lo mismo que «qué te falta», pero contra lo que definió el alumno. */
export function veredictoCriterio(s: Seguimiento, criterio: CriterioAprobacion): { promocion: ResultadoNivel; regular: ResultadoNivel } {
  const total = criterio.instancias ?? null;
  const evaluaciones = s.filas.map(f => f.evaluacion);
  const de = (nivel: Nivel): ResultadoNivel => ajustar(exigir(condicionDe(criterio[nivel], s, total, nivel), evaluaciones, nivel), evaluaciones, hayObligatoriaCargada(evaluaciones),
    llenas => veredictoCriterio(conEvaluaciones(s, llenas), criterio)[nivel])!;
  return { promocion: de('promocion'), regular: de('regular') };
}

/** Tolerancia para que «exactamente 7» no quede en 6,999999… */
const EPS = 1e-9;

/** Las evaluaciones que cuentan: un recuperatorio que apunta a otra ocupa su lugar (con su nota, si ya la tiene). */
function itemsQueCuentan(s: Seguimiento): { nota: number | null; peso?: number; opcional?: boolean }[] {
  const evaluaciones = s.filas.map(f => f.evaluacion);
  return s.filas
    .filter(f => !reemplazaA(f.evaluacion, evaluaciones) && !f.evaluacion.conceptual)
    .map(f => ({ nota: f.reemplazadaPor ? f.reemplazadaPor.nota : f.evaluacion.nota, ...(f.evaluacion.peso !== undefined ? { peso: f.evaluacion.peso } : {}), ...(f.evaluacion.opcional ? { opcional: true } : {}) }));
}

/** Regla por puntos: cada evaluación vale `peso` puntos y su nota de 1 a 10 es la proporción que obtuviste. */
function evaluarPuntos(min: number, total: number, s: Seguimiento, ciclo: number): ResultadoNivel {
  const fuente = `según la planificación ${ciclo} se piden ${formatearNota(min)} de ${formatearNota(total)} puntos o más`;
  const todos = itemsQueCuentan(s);
  const items = todos.filter(i => !i.opcional);
  // Una opcional sin puntos asignados no puede sumar
  const opcionales = todos.filter(i => i.opcional && i.nota !== null && i.peso !== undefined);
  const conNota = items.filter(i => i.nota !== null);
  if (!conNota.length && !opcionales.length) return { estado: 'pendiente', detalles: [`Se cuentan puntos: ${fuente}. Todavía no cargaste notas.`] };
  if (items.some(i => i.peso === undefined)) {
    return { estado: 'pendiente', detalles: [`Se cuentan puntos: ${fuente}. Para contarlos, cada nota necesita cuántos puntos vale (su porcentaje) y la nota de 1 a 10 que sacaste en ella.`] };
  }
  const asignados = items.reduce((a, i) => a + i.peso!, 0);
  if (asignados > total + EPS) {
    return { estado: 'pendiente', detalles: [`Las notas cargadas valen ${formatearNota(asignados)} puntos, más que los ${formatearNota(total)} de la materia: revisá cuánto vale cada una.`] };
  }
  let obtenidos = conNota.reduce((a, i) => a + (i.nota! / 10) * i.peso!, 0);
  let tope: number | null = null;
  if (opcionales.length) {
    // Suman aparte de los puntos de la materia, y solo si suben la proporción
    const extra = opcionales.map(i => ({ clave: i, nota: i.nota!, peso: i.peso! }));
    const con = (suma: number) => {
      const r = mejorPromedio(suma, total, extra);
      return (r.suma / r.peso) * (total / 10);
    };
    const base = obtenidos * 10;
    tope = con(base + 10 * Math.max(0, total - conNota.reduce((a, i) => a + i.peso!, 0)));
    obtenidos = con(base);
  }
  const enJuego = Math.max(0, total - conNota.reduce((a, i) => a + i.peso!, 0));
  const llevas = `Llevás ${formatearContra(obtenidos, min)} de ${formatearNota(total)} puntos`;
  if (obtenidos >= min - EPS) return { estado: 'cumple', detalles: [`${llevas}; ${fuente}.`] };
  if ((tope ?? obtenidos + enJuego) < min - EPS) {
    const quedan = enJuego < EPS ? 'no quedan puntos en juego' : `quedan ${formatearNota(enJuego)} en juego`;
    return { estado: 'no-cumple', detalles: [`${llevas} y ${quedan}: ya no se llega a ${formatearNota(min)}; ${fuente}.`] };
  }
  const faltan = Math.ceil((min - obtenidos - EPS) * 100) / 100;
  return { estado: 'pendiente', detalles: [`${llevas}: te faltan ${formatearNota(faltan)} puntos y quedan ${formatearNota(enJuego)} en juego; ${fuente}.`] };
}

/** Regla por partes ponderadas: cada parte con su mínimo y un promedio ponderado de las partes. */
function evaluarPartes(c: CondicionRegla, regla: ReglaCursada, s: Seguimiento): ResultadoNivel {
  const partes = regla.partes ?? [];
  const fuente = `según la planificación ${regla.ciclo}`;
  const nombres = partes.map(p => p.nombre).join(', ');
  const necesarias = c.partesAprobadasMin ?? partes.length;
  const mismoMin = partes.every(p => p.min === partes[0]?.min);
  const minimos = mismoMin ? `con ${formatearNota(partes[0]?.min ?? 0)} o más` : `cada una con su mínimo: ${partes.map(p => `${p.nombre} ${formatearNota(p.min)}`).join(', ')}`;
  const aprobar = necesarias === partes.length ? `todas las partes (${nombres}) aprobadas` : `al menos ${necesarias} de ${partes.length} partes (${nombres}) aprobadas`;
  const pide = c.promedioMin !== undefined
    ? `Se pide ${aprobar}, ${minimos}, y promedio de ${textoMin(c.promedioMin, c.estricto)}, ${fuente}.`
    : `Se pide ${aprobar}, ${minimos}, ${fuente}.`;

  const evaluaciones = s.filas.map(f => f.evaluacion);
  if (!evaluaciones.some(e => e.nota !== null)) return { estado: 'pendiente', detalles: [`${pide} Todavía no cargaste notas.`] };
  const estructura = { partes: partes.map(p => ({ id: p.id, nombre: p.nombre, peso: p.peso })), sinMinimo: true };
  const calc = calcular({ evaluaciones, estructura }, s.umbrales, null, { catedra: true });
  if (calc.partes.every(p => p.items.length === 0)) {
    return { estado: 'pendiente', detalles: [pide, `Para calcular, indicá a qué parte (${nombres}) corresponde cada nota.`] };
  }
  // Sin porcentajes en una parte que la planificación pondera, valdrían todas igual: no se supone
  const avisos = calc.partes.flatMap((p, i) => {
    const comp = partes[i]!.componentes ?? [];
    if (comp.length > 1 && p.items.some(it => !it.noCuenta && it.evaluacion.peso === undefined)) {
      return [`En «${p.parte.nombre}» la planificación pondera ${comp.map(x => `${x.nombre} ${formatearNota(x.peso)} %`).join(' y ')}: poné el porcentaje de cada nota.`];
    }
    return p.aviso ? [p.aviso] : [];
  });
  if (avisos.length) return { estado: 'pendiente', detalles: [pide, ...avisos] };

  const estados = calc.partes.map((p, i) => (!p.completa ? 'pendiente' : p.nota! >= partes[i]!.min - EPS ? 'aprobada' : 'desaprobada'));
  const desaprobadas = calc.partes.filter((_, i) => estados[i] === 'desaprobada');
  const aprobadas = estados.filter(e => e === 'aprobada').length;
  const detalles: string[] = [];
  const mal = partes.length - desaprobadas.length < necesarias;
  if (mal) {
    for (const p of desaprobadas) {
      const min = partes[calc.partes.indexOf(p)]!.min;
      detalles.push(`«${p.parte.nombre}» (${formatearContra(p.nota!, min)}) no llega a ${formatearNota(min)}. Mirá si la cátedra te deja recuperarla.`);
    }
  } else if (aprobadas >= necesarias) {
    detalles.push(necesarias === partes.length ? `Las ${partes.length} partes están aprobadas.` : `Tenés ${aprobadas} de ${partes.length} partes aprobadas; se piden ${necesarias}.`);
  }

  let suma = 0;
  let pesoCargado = 0;
  for (const p of calc.partes) {
    for (const it of p.items) {
      if (it.nota === null) continue;
      suma += p.fraccion * it.fraccion * it.nota;
      pesoCargado += p.fraccion * it.fraccion;
    }
  }
  const pendiente = Math.max(0, 1 - pesoCargado);
  const completo = pendiente < EPS && calc.partes.every(p => p.completa);
  let promedioMal = false;
  if (c.promedioMin !== undefined) {
    const pm = c.promedioMin;
    if (usaOpciones({ evaluaciones }) && !completo) {
      // Con opcionales la cuenta no es lineal: se busca con el mismo cálculo
      const conTodo = (nota: number) => {
        const faltan = new Set(efectivas(evaluaciones).filter(x => !x.e.conceptual && !x.e.opcional && x.nota === null).map(x => x.e.id));
        const lleno = calcular({ evaluaciones: evaluaciones.map(e => (faltan.has(e.id) ? { ...e, nota } : e)), estructura }, s.umbrales, null, { catedra: true });
        const items = lleno.partes.flatMap(p => p.items.filter(it => it.nota !== null).map(it => ({ w: p.fraccion * it.fraccion, n: it.nota! })));
        return items.reduce((a, x) => a + x.w * x.n, 0) + nota * Math.max(0, 1 - items.reduce((a, x) => a + x.w, 0));
      };
      const necesario = menorNota(y => llega(conTodo(y), pm, c.estricto));
      if (necesario > 10) {
        promedioMal = true;
        detalles.push(`Para un promedio de ${textoMin(pm, c.estricto)} ya no alcanza ni con 10 en lo que falta (${fuente}).`);
      } else {
        detalles.push(necesario <= 1 ? `Con lo cargado, el promedio de ${textoMin(pm, c.estricto)} ya está encaminado (${fuente}).` : `Para un promedio de ${textoMin(pm, c.estricto)} necesitás ${formatearNota(necesario)} en lo que falta (${fuente}).`);
      }
    } else if (completo) {
      promedioMal = !(c.estricto ? suma > pm + EPS : suma >= pm - EPS);
      detalles.push(`Promedio ${formatearContra(suma, pm)}; ${fuente} se pide ${textoMin(pm, c.estricto)}.`);
    } else {
      const necesario = (pm - suma) / pendiente;
      if (necesario > 10 + EPS || (c.estricto && necesario >= 10 - EPS)) {
        promedioMal = true;
        detalles.push(`Para un promedio de ${textoMin(pm, c.estricto)} ya no alcanza ni con 10 en lo que falta (${fuente}).`);
      } else if (necesario <= 1) {
        detalles.push(`Con lo cargado, el promedio de ${textoMin(pm, c.estricto)} ya está encaminado (${fuente}).`);
      } else {
        detalles.push(`Para un promedio de ${textoMin(pm, c.estricto)} necesitás ${c.estricto ? 'más de ' : ''}${formatearNota(Math.ceil((necesario - EPS) * 100) / 100)} en lo que falta (${fuente}).`);
      }
    }
  }
  const estado: EstadoCondicion = mal || promedioMal ? 'no-cumple' : completo && aprobadas >= necesarias ? 'cumple' : 'pendiente';
  return { estado, detalles };
}

export function queFalta(s: Seguimiento, regla: ReglaCursada): QueFalta {
  const q = queDiceLaRegla(s, regla);
  if (!q.calculable) return q;
  // Las conceptuales y las notas mínimas propias se suman a la regla: nunca la aflojan
  const evaluaciones = s.filas.map(f => f.evaluacion);
  // Una opcional solo puede sumar en una parte de la regla o, por puntos, si dice cuánto vale
  const puedeSumar = (e: Evaluacion) => (regla.tipo === 'partes' ? !!regla.partes?.some(p => p.id === e.parte) : regla.tipo !== 'puntos' || e.peso !== undefined);
  const de = (nivel: Nivel) => ajustar(exigir(q[nivel], evaluaciones, nivel), evaluaciones, hayObligatoriaCargada(evaluaciones),
    llenas => queFalta(conEvaluaciones(s, llenas), regla)[nivel], puedeSumar);
  const promocion = de('promocion');
  const regular = de('regular');
  return { ...q, ...(promocion ? { promocion } : {}), ...(regular ? { regular } : {}) };
}

function queDiceLaRegla(s: Seguimiento, regla: ReglaCursada): QueFalta {
  if (regla.tipo === 'puntos' && regla.puntosTotal) {
    const total = regla.puntosTotal;
    const nivel = (c?: CondicionRegla) => (c?.puntosMin !== undefined ? evaluarPuntos(c.puntosMin, total, s, regla.ciclo) : undefined);
    const promocion = nivel(regla.promocion);
    const regular = nivel(regla.regular);
    return { calculable: true, ...(promocion ? { promocion } : {}), ...(regular ? { regular } : {}), dependeDeVos: regla.tambien };
  }
  if (regla.tipo === 'partes' && regla.partes?.length) {
    return {
      calculable: true,
      ...(regla.promocion ? { promocion: evaluarPartes(regla.promocion, regla, s) } : {}),
      ...(regla.regular ? { regular: evaluarPartes(regla.regular, regla, s) } : {}),
      dependeDeVos: regla.tambien,
    };
  }
  if (regla.tipo !== 'notas') return { calculable: false, dependeDeVos: regla.tambien };
  return {
    calculable: true,
    ...(regla.promocion ? { promocion: condicionDe(regla.promocion, s, regla.instancias, null) } : {}),
    ...(regla.regular ? { regular: condicionDe(regla.regular, s, regla.instancias, null) } : {}),
    dependeDeVos: regla.tambien,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// La regla de la cátedra en la pantalla de notas. Las de puntos y partes necesitan que cada nota diga a qué parte va
// y cuánto vale, y eso solo se carga con una estructura: con la de la cátedra se calcula la regla; si no, se ofrece.

export { PARTE_PUNTOS };

/**
 * - `calcula`: se muestra el veredicto de la regla.
 * - `ofrecer`: regla por puntos o partes sin la estructura de la cátedra: se ofrece usarla.
 * - `propia`: regla de notas, pero el alumno armó lo suyo (estructura o criterio) y eso manda.
 * - `texto`: no se calcula.
 */
export type ModoRegla = 'calcula' | 'ofrecer' | 'propia' | 'texto';

export interface ReglaEnCursada {
  modo: ModoRegla;
  /** Solo con `calcula`. En puntos y partes vienen los dos, para mostrarlos en lugar de los de la estructura. */
  promocion?: ResultadoNivel;
  regular?: ResultadoNivel;
  dependeDeVos: string[];
  /** Regla por puntos: cómo cuenta una nota, en una línea. */
  puntos?: string;
}

/** Los ids de las partes que tiene que tener la estructura de la cursada para calcular la regla. null si no usa partes. */
function partesDeRegla(regla: ReglaCursada): string[] | null {
  if (regla.tipo === 'partes' && regla.partes?.length) return regla.partes.map(p => p.id);
  if (regla.tipo === 'puntos' && regla.puntosTotal) return [PARTE_PUNTOS];
  return null;
}

export function reglaEnCursada(c: Pick<Cursada, 'evaluaciones' | 'umbrales' | 'estructura' | 'criterio'>, regla: ReglaCursada): ReglaEnCursada {
  const q = queFalta(seguimientoCursada(c, regla), regla);
  const dependeDeVos = q.dependeDeVos;
  if (!q.calculable) return { modo: 'texto', dependeDeVos };
  const ids = partesDeRegla(regla);
  if (!ids) {
    if (c.estructura || c.criterio) return { modo: 'propia', dependeDeVos };
    return { modo: 'calcula', ...(q.promocion ? { promocion: q.promocion } : {}), ...(q.regular ? { regular: q.regular } : {}), dependeDeVos };
  }
  const total = regla.puntosTotal ?? 0;
  const puntos = regla.tipo === 'puntos'
    ? `Un 8 en algo que vale 20 puntos suma 16 de ${formatearNota(total)}: cargá los puntos como porcentaje de cada nota.`
    : undefined;
  const propias = c.estructura?.partes.map(p => p.id) ?? [];
  const coincide = propias.length === ids.length && ids.every(id => propias.includes(id));
  if (!coincide) return { modo: 'ofrecer', dependeDeVos, ...(puntos ? { puntos } : {}) };
  const sinNumero = (nivel: string): ResultadoNivel => ({ estado: 'pendiente', detalles: [`La planificación ${regla.ciclo} no fija un mínimo para ${nivel}.`] });
  return {
    modo: 'calcula',
    promocion: q.promocion ?? sinNumero('promocionar'),
    regular: q.regular ?? sinNumero('regularizar'),
    dependeDeVos,
    ...(puntos ? { puntos } : {}),
  };
}
