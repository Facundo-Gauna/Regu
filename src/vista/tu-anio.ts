// «Tu año en Regu»: las cifras de la tarjeta para compartir. Solo números de la carrera, nada personal.
// Reutiliza los promedios de Progreso (calcularPromedios) para que la tarjeta y la pantalla digan lo mismo.

import type { DatosUsuario, Fecha, Resumen } from '../motor/index.ts';
import { calcularPromedios } from './promedios.ts';

export interface TuAnio {
  anio: number;
  /** Obligatorias aprobadas con fecha de aprobación en `anio`. */
  aprobadasAnio: number;
  /** Obligatorias aprobadas en total. */
  aprobadasTotal: number;
  /** Obligatorias del plan. */
  totalPlan: number;
  /** Avance de la carrera en % entero (aprobadas / total del plan). */
  avancePct: number;
  /** Promedio de la carrera (el mismo de Progreso), no solo del año. */
  promedioSinAplazos: number | null;
  promedioConAplazos: number | null;
  /** La nota más alta entre las materias aprobadas en el año. null si ninguna tiene nota. */
  mejorNota: number | null;
  /** Racha actual de finales aprobados: ver `rachaActual`. */
  racha: number;
  /** Finales rendidos (aprobados o aplazados) en el año; sirve para saber si hay algo que contar. */
  finalesAnio: number;
  /** false si no hay nada del año para mostrar (ni aprobaciones ni finales rendidos). */
  hayDatos: boolean;
}

type ResumenMinimo = { materias: { clase: string; estado: Pick<Resumen['materias'][number]['estado'], 'estado' | 'nota' | 'forma' | 'fechaAprobacion'> }[] };
type DatosMinimos = Pick<DatosUsuario, 'materias'>;

const delAnio = (f: Fecha | undefined, anio: number) => f !== undefined && f.startsWith(`${anio}-`);

/**
 * Racha actual: de todos los finales con resultado (aprobado o insuficiente; los ausentes ni suman ni cortan),
 * ordenados por fecha, es la cantidad de aprobados seguidos contando desde el último hacia atrás, hasta el primer aplazo.
 * Una materia aprobada por final que figura solo en `aprobacion` (sin el intento cargado) también cuenta como final aprobado.
 * Con la misma fecha, el aplazo se considera anterior al aprobado (se rinde otra materia y se sigue). Directas y equivalencias no cuentan.
 */
export function rachaActual(datos: DatosMinimos): number {
  const eventos: { fecha: Fecha; ok: boolean }[] = [];
  for (const m of datos.materias) {
    let aprobadoCargado = false;
    for (const f of m.finales) {
      if (f.resultado === 'ausente') continue;
      eventos.push({ fecha: f.fecha, ok: f.resultado === 'aprobado' });
      if (f.resultado === 'aprobado') aprobadoCargado = true;
    }
    if (m.aprobacion?.forma === 'final' && !aprobadoCargado) eventos.push({ fecha: m.aprobacion.fecha, ok: true });
  }
  eventos.sort((a, b) => a.fecha.localeCompare(b.fecha) || Number(a.ok) - Number(b.ok));
  let racha = 0;
  for (let i = eventos.length - 1; i >= 0 && eventos[i]!.ok; i--) racha++;
  return racha;
}

export function calcularTuAnio(resumen: ResumenMinimo, datos: DatosMinimos, anio: number): TuAnio {
  const obligatorias = resumen.materias.filter(x => x.clase === 'materia');
  const aprobadas = obligatorias.filter(x => x.estado.estado === 'aprobada');
  const delAnioAprobadas = aprobadas.filter(x => delAnio(x.estado.fechaAprobacion, anio));
  const notas = delAnioAprobadas.filter(x => x.estado.nota != null && x.estado.forma !== 'equivalencia').map(x => x.estado.nota!);
  const prom = calcularPromedios(resumen as Resumen, datos as DatosUsuario);
  const finalesAnio = datos.materias.flatMap(m => m.finales).filter(f => f.resultado !== 'ausente' && delAnio(f.fecha, anio)).length;
  return {
    anio,
    aprobadasAnio: delAnioAprobadas.length,
    aprobadasTotal: aprobadas.length,
    totalPlan: obligatorias.length,
    avancePct: obligatorias.length ? Math.round((aprobadas.length / obligatorias.length) * 100) : 0,
    promedioSinAplazos: prom.sinAplazos,
    promedioConAplazos: prom.conAplazos,
    mejorNota: notas.length ? Math.max(...notas) : null,
    racha: rachaActual(datos),
    finalesAnio,
    hayDatos: delAnioAprobadas.length > 0 || finalesAnio > 0,
  };
}

const num = (n: number) => n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** «6 este año · 18 de 41» */
export const fraseMaterias = (t: TuAnio) => `${t.aprobadasAnio} este año · ${t.aprobadasTotal} de ${t.totalPlan}`;

export type Dato = 'materias' | 'promedio' | 'avance' | 'mejorNota' | 'racha';

/** Qué datos se muestran en la tarjeta (todos por defecto). */
export type Visibles = Record<Dato, boolean>;
export const TODOS_VISIBLES: Visibles = { materias: true, promedio: true, avance: true, mejorNota: true, racha: true };

export const rachaTexto = (n: number) => (n === 1 ? '1 final aprobado seguido' : `${n} finales aprobados seguidos`);

/** Texto alternativo de la imagen: lo mismo que se ve, en una frase. */
export function textoAlternativo(t: TuAnio, carrera: string, v: Visibles): string {
  const partes = [`Tu año en Regu ${t.anio}`, carrera];
  if (v.materias) partes.push(`Materias aprobadas: ${fraseMaterias(t)}`);
  if (v.promedio) partes.push(`Promedio sin aplazos ${t.promedioSinAplazos === null ? 'sin datos' : num(t.promedioSinAplazos)}, con aplazos ${t.promedioConAplazos === null ? 'sin datos' : num(t.promedioConAplazos)}`);
  if (v.avance) partes.push(`Avance de la carrera: ${t.avancePct} %`);
  if (v.mejorNota) partes.push(`Mejor nota del año: ${t.mejorNota === null ? 'sin datos' : num(t.mejorNota)}`);
  if (v.racha) partes.push(`Racha: ${rachaTexto(t.racha)}`);
  return `${partes.join('. ')}.`;
}

export { num as formatoNota };
