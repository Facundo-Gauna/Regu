// Un mes en grilla, como el calendario de la facultad: los días de examen, de inscripción y los feriados marcados.

import type { ConsultaCalendario, Fecha } from '../motor/index.ts';
import { diaSemana, sumarDias } from '../motor/fechas.ts';
import { construirAgenda, nombreMes, type ItemAgenda } from './agenda.ts';

export type MarcaDia = 'examen' | 'mesas-moviles' | 'inscripcion' | 'feriado' | 'clases' | 'receso' | 'inscripcion-cursado' | 'evento' | 'evaluacion';

/** Qué muestra la grilla: solo los finales, o todo el calendario académico. */
export type VistaMes = 'finales' | 'academico';

export interface Dia {
  fecha: Fecha;
  numero: number;
  /** false para los días del mes anterior o siguiente que completan la semana. */
  delMes: boolean;
  marcas: MarcaDia[];
  hoy: boolean;
  /** Fin de semana: los exámenes se toman de lunes a viernes. */
  finde: boolean;
  /** Lo que pasa ese día, para mostrar al tocarlo. */
  eventos: ItemAgenda[];
  feriado?: string;
}

export interface Mes {
  clave: string;
  titulo: string;
  semanas: Dia[][];
}

const FINALES: Record<string, MarcaDia> = { turno: 'examen', 'mesas-moviles': 'mesas-moviles', 'inscripcion-final': 'inscripcion' };
const ACADEMICO: Record<string, MarcaDia> = { ...FINALES, cursado: 'clases', receso: 'receso', 'inscripcion-cursado': 'inscripcion-cursado', evento: 'evento', evaluacion: 'evaluacion' };
/** Marcas que también van el fin de semana (las inscripciones y los avisos corren todos los días). */
const TODOS_LOS_DIAS: ReadonlySet<string> = new Set(['inscripcion-final', 'inscripcion-cursado', 'evento', 'receso', 'evaluacion']);

/** "2026-12" más o menos n meses. */
export function moverMes(clave: string, n: number): string {
  const [a, m] = clave.split('-').map(Number) as [number, number];
  const total = a * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** El mes con semanas de lunes a domingo, con los finales, las inscripciones y los feriados marcados (y las clases, los recesos y los parciales y entregas en la vista académica). */
export function armarMes(cal: ConsultaCalendario, clave: string, hoy: Fecha, vista: VistaMes = 'finales', evaluaciones: ItemAgenda[] = []): Mes {
  const TIPOS = vista === 'academico' ? ACADEMICO : FINALES;
  const primero = `${clave}-01`;
  const ultimo = sumarDias(`${moverMes(clave, 1)}-01`, -1);
  // diaSemana: 0 = domingo. La grilla arranca el lunes
  const inicio = sumarDias(primero, -((diaSemana(primero) + 6) % 7));
  const fin = sumarDias(ultimo, (7 - diaSemana(ultimo)) % 7);
  const eventos = construirAgenda(cal, inicio, fin, evaluaciones).filter(i => i.tipo in TIPOS);
  const feriados = new Map(cal.cal.feriados.map(f => [f.fecha, f.nombre]));

  const semanas: Dia[][] = [];
  for (let f = inicio; f <= fin; f = sumarDias(f, 1)) {
    const finde = diaSemana(f) === 0 || diaSemana(f) === 6;
    let deHoy = eventos.filter(e => e.desde <= f && f <= e.hasta && (TODOS_LOS_DIAS.has(e.tipo) || !finde));
    // En el receso no hay clases, aunque caiga dentro del cuatrimestre
    if (deHoy.some(e => e.tipo === 'receso')) deHoy = deHoy.filter(e => e.tipo !== 'cursado');
    const marcas = [...new Set(deHoy.map(e => TIPOS[e.tipo]!))];
    const feriado = feriados.get(f);
    if (feriado) marcas.push('feriado');
    const dia: Dia = { fecha: f, numero: Number(f.slice(8)), delMes: f.slice(0, 7) === clave, marcas, hoy: f === hoy, finde, eventos: deHoy, ...(feriado ? { feriado } : {}) };
    if (diaSemana(f) === 1) semanas.push([]);
    semanas.at(-1)!.push(dia);
  }
  return { clave, titulo: nombreMes(clave), semanas };
}

/** El mes que conviene mostrar primero: el del turno en curso o el próximo; si no hay, el de hoy. */
export function mesInicial(cal: ConsultaCalendario, hoy: Fecha): string {
  const proximo = [...cal.cal.periodosExamen].filter(p => p.hasta >= hoy).sort((a, b) => a.desde.localeCompare(b.desde))[0];
  if (!proximo) return hoy.slice(0, 7);
  return (proximo.desde < hoy ? hoy : proximo.desde).slice(0, 7);
}
