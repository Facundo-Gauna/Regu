// Cómo viene una cursada: las notas cargadas, el promedio y la mínima, contra unas referencias que fija el usuario.
//
// Es un resumen de hechos, NO una promesa: no dice "vas a promocionar". Las reglas de cada cátedra son muy distintas
// (hay promedios, mínimos por instancia, porcentajes, recuperatorios que mantienen o hacen perder la promoción), así que
// el valor por defecto (8 / 6, o 7 / 6 en las materias
// básicas) se muestra siempre como "sin confirmar" hasta que el usuario lo ajusta.

import { calcular, formatearContra, formatearTotal } from './estructura.ts';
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
    if (e.tipo === 'recuperatorio' && e.reemplazaA && e.nota !== null && evaluaciones.some(o => o.id === e.reemplazaA && o.id !== e.id)) {
      reemplazo.set(e.reemplazaA, e);
    }
  }
  const filas: FilaEvaluacion[] = evaluaciones.map(e => ({
    evaluacion: e,
    vigente: !reemplazo.has(e.id),
    ...(reemplazo.has(e.id) ? { reemplazadaPor: reemplazo.get(e.id)! } : {}),
    nivel: nivelDe(e.nota, umbrales),
  }));

  const vigentes = filas.filter(f => f.vigente).map(f => f.evaluacion);
  const conNota = vigentes.filter(e => e.nota !== null);
  const suma = conNota.reduce((s, e) => s + e.nota!, 0);
  const promedio = conNota.length ? Math.round((suma / conNota.length) * 100) / 100 : null;
  const peor = conNota.reduce<Evaluacion | null>((m, e) => (m === null || e.nota! < m.nota! ? e : m), null);

  return {
    filas,
    conNota: conNota.length,
    pendientes: vigentes.filter(e => e.nota === null),
    promedio,
    promedioRedondeado: promedio === null ? null : Math.round(promedio),
    minima: peor ? { nota: peor.nota!, nombre: peor.nombre } : null,
    umbrales,
    criterio,
    umbralesPropios: c.umbrales !== undefined,
    origenUmbrales: c.umbrales !== undefined ? 'usuario' : dePlantilla ? 'plantilla' : deRegla ? 'planificacion' : basica ? 'basicas' : 'general',
    enPromocion: conNota.filter(e => e.nota! >= umbrales.promocion).length,
    enRegular: conNota.filter(e => e.nota! >= umbrales.regular).length,
    debajo: conNota.filter(e => e.nota! < umbrales.regular),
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
  if (s.promedio === null) return `${s.pendientes.length} sin nota`;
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

/** Lo mismo que «qué te falta», pero contra lo que definió el alumno. */
export function veredictoCriterio(s: Seguimiento, criterio: CriterioAprobacion): { promocion: ResultadoNivel; regular: ResultadoNivel } {
  const total = criterio.instancias ?? null;
  return { promocion: evaluarCondicion(criterio.promocion, s, total), regular: evaluarCondicion(criterio.regular, s, total) };
}

/** Tolerancia para que «exactamente 7» no quede en 6,999999… */
const EPS = 1e-9;

/** Las evaluaciones que cuentan: un recuperatorio que apunta a otra ocupa su lugar (con su nota, si ya la tiene). */
function itemsQueCuentan(s: Seguimiento): { nota: number | null; peso?: number }[] {
  const ids = new Set(s.filas.map(f => f.evaluacion.id));
  return s.filas
    .filter(f => !(f.evaluacion.tipo === 'recuperatorio' && f.evaluacion.reemplazaA && f.evaluacion.reemplazaA !== f.evaluacion.id && ids.has(f.evaluacion.reemplazaA)))
    .map(f => ({ nota: f.reemplazadaPor ? f.reemplazadaPor.nota : f.evaluacion.nota, ...(f.evaluacion.peso !== undefined ? { peso: f.evaluacion.peso } : {}) }));
}

/** Regla por puntos: cada evaluación vale `peso` puntos y su nota de 1 a 10 es la proporción que obtuviste. */
function evaluarPuntos(min: number, total: number, s: Seguimiento, ciclo: number): ResultadoNivel {
  const fuente = `según la planificación ${ciclo} se piden ${formatearNota(min)} de ${formatearNota(total)} puntos o más`;
  const items = itemsQueCuentan(s);
  const conNota = items.filter(i => i.nota !== null);
  if (!conNota.length) return { estado: 'pendiente', detalles: [`Se cuentan puntos: ${fuente}. Todavía no cargaste notas.`] };
  if (items.some(i => i.peso === undefined)) {
    return { estado: 'pendiente', detalles: [`Se cuentan puntos: ${fuente}. Para contarlos, cada nota necesita cuántos puntos vale (su porcentaje) y la nota de 1 a 10 que sacaste en ella.`] };
  }
  const asignados = items.reduce((a, i) => a + i.peso!, 0);
  if (asignados > total + EPS) {
    return { estado: 'pendiente', detalles: [`Las notas cargadas valen ${formatearNota(asignados)} puntos, más que los ${formatearNota(total)} de la materia: revisá cuánto vale cada una.`] };
  }
  const obtenidos = conNota.reduce((a, i) => a + (i.nota! / 10) * i.peso!, 0);
  const enJuego = Math.max(0, total - conNota.reduce((a, i) => a + i.peso!, 0));
  const llevas = `Llevás ${formatearContra(obtenidos, min)} de ${formatearNota(total)} puntos`;
  if (obtenidos >= min - EPS) return { estado: 'cumple', detalles: [`${llevas}; ${fuente}.`] };
  if (obtenidos + enJuego < min - EPS) {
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
  const calc = calcular({ evaluaciones, estructura: { partes: partes.map(p => ({ id: p.id, nombre: p.nombre, peso: p.peso })), sinMinimo: true } }, s.umbrales);
  if (calc.partes.every(p => p.items.length === 0)) {
    return { estado: 'pendiente', detalles: [pide, `Para calcular, indicá a qué parte (${nombres}) corresponde cada nota.`] };
  }
  // Sin porcentajes en una parte que la planificación pondera, valdrían todas igual: no se supone
  const avisos = calc.partes.flatMap((p, i) => {
    const comp = partes[i]!.componentes ?? [];
    if (comp.length > 1 && p.items.some(it => it.evaluacion.peso === undefined)) {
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
    if (completo) {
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
    ...(regla.promocion ? { promocion: evaluarCondicion(regla.promocion, s, regla.instancias) } : {}),
    ...(regla.regular ? { regular: evaluarCondicion(regla.regular, s, regla.instancias) } : {}),
    dependeDeVos: regla.tambien,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// La regla de la cátedra en la pantalla de notas. Las de puntos y partes necesitan que cada nota diga a qué parte va
// y cuánto vale, y eso solo se carga con una estructura: con la de la cátedra se calcula la regla; si no, se ofrece.

/** Id de la única parte de la estructura de una regla por puntos: ahí cada nota lleva sus puntos como porcentaje. */
export const PARTE_PUNTOS = 'puntos';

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
