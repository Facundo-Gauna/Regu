// Cursar con otra carrera (S6): dónde se puede cursar cada materia (la carrera propia y las otras que la dictan) y qué
// conviene adelantar el próximo cuatrimestre con otra carrera. Puro: no toca los datos ni el motor.
//
// Reglas (L9): valen SIEMPRE las correlativas de la carrera en la que estás anotado (Sistemas), aunque cursés con otra;
// por eso la disponibilidad sale del motor (`cursar.puede`), que usa el plan ISI. El cuatrimestre de otra carrera es un
// dato no oficial: siempre «a confirmar». El horario es aproximado («puede cambiar») o «sin conocer».

import type { ConsultaCalendario, Cuatrimestre, EstadoMateria, Fecha, FranjaHoraria, Id, Plan } from '../motor/index.ts';
import type { ArchivoOferta, CuatrimestreOferta } from '../datos/oferta.ts';
import { cumpleFiltro, type ItemLista } from './materias.ts';
import { proximoCuatrimestre } from './inicio.ts';
import { DIAS, ordenarFranjas } from './horarios.ts';
import type { Mensaje } from './mensajes.ts';

/** «Ingeniería Electrónica» → «Electrónica»; «Ingeniería en Sistemas de Información» → «Sistemas». */
const nombreCorto = (nombre: string) => nombre.replace(/^Ingenier[ií]a\s+(en\s+)?/i, '').replace(/^Sistemas de Informaci[oó]n$/i, 'Sistemas');

/** Cómo se nombra en pantalla la carrera propia: la del plan activo. */
export const carreraPropia = (plan: Plan): string => nombreCorto(plan.carrera.nombre);

const CARRERA_POR_DEFECTO = 'Sistemas';

/** La línea fija de «Dónde se puede cursar». */
export const correlativasPropias = (carrera: string) => `Valen las correlativas de tu carrera (${carrera}), aunque cursés con otra. Confirmalo con la facultad.`;
export const CORRELATIVAS_PROPIAS = correlativasPropias(CARRERA_POR_DEFECTO);

export interface OpcionCursar {
  /** Nombre corto: «Sistemas», «Electrónica». */
  carrera: string;
  /** true para la carrera en la que estás anotado. */
  propia: boolean;
  /** null si el plan no lo dice. */
  cuatrimestre: CuatrimestreOferta | null;
  /** Horario aproximado; null = sin conocer. */
  horarios: FranjaHoraria[] | null;
  /** Dato no oficial: el de otra carrera siempre lo es. */
  aConfirmar: boolean;
}

/** La opción de la carrera propia (del régimen del plan activo) y, después, cada otra carrera que la dicta según la oferta. */
export function opcionesParaCursar(materiaId: Id, plan: Plan, oferta: ArchivoOferta | null): OpcionCursar[] {
  const materia = [...plan.materias, ...plan.electivas].find(m => m.id === materiaId);
  const propia: OpcionCursar[] = materia ? [{ carrera: carreraPropia(plan), propia: true, cuatrimestre: materia.regimen, horarios: null, aConfirmar: false }] : [];
  const otras = (oferta?.ofertas ?? [])
    .filter(o => o.materiaId === materiaId)
    .map((o): OpcionCursar => {
      const carrera = oferta!.carreras.find(c => c.id === o.carrera);
      return { carrera: nombreCorto(carrera?.nombre ?? o.carrera), propia: false, cuatrimestre: o.cuatrimestre, horarios: o.horarios, aConfirmar: true };
    });
  return [...propia, ...otras];
}

/** Se muestra si otra carrera la dicta y todavía te falta cursarla (no si está aprobada o regular). */
export function mostrarDondeCursar(estado: EstadoMateria, opciones: readonly OpcionCursar[]): boolean {
  return opciones.some(o => !o.propia) && estado !== 'aprobada' && estado !== 'regular';
}

const nombreCuatri = (c: CuatrimestreOferta | null) => (c === null ? 'Cuatrimestre sin conocer' : c === 'anual' ? 'Anual' : c);

/** «1C con Sistemas», «2C con Electrónica (a confirmar)». */
export function textoOpcion(o: OpcionCursar): string {
  return `${nombreCuatri(o.cuatrimestre)} con ${o.carrera}${o.aConfirmar ? ' (a confirmar)' : ''}`;
}

const diaCorto = (d: FranjaHoraria['dia']) => (DIAS.find(x => x.valor === d)?.corto ?? d).toLowerCase();
const unir = (partes: string[]) => (partes.length <= 1 ? partes.join('') : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`);

/** «mié y vie 14:00–17:20 (aprox., puede cambiar)», o «Horario: sin conocer». Nunca se inventa. */
export function textoHorario(horarios: readonly FranjaHoraria[] | null): string {
  if (!horarios?.length) return 'Horario: sin conocer';
  // Los días con la misma franja se juntan: «mié y vie 14:00–17:20»
  const grupos = new Map<string, string[]>();
  for (const f of ordenarFranjas(horarios)) {
    const clave = `${f.inicio}–${f.fin}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), diaCorto(f.dia)]);
  }
  return `${unir([...grupos].map(([hora, dias]) => `${unir(dias)} ${hora}`))} (aprox., puede cambiar)`;
}

/** ¿Esa carrera dicta la materia en ese cuatrimestre? Una anual arranca en el 1C. */
const dictaEn = (c: CuatrimestreOferta | null, q: Cuatrimestre) => c === q || (c === 'anual' && q === '1C');

export interface SugerenciaOferta {
  materiaId: Id;
  nombre: string;
  carrera: string;
  /** El cuatrimestre de la otra carrera. */
  cuatrimestre: CuatrimestreOferta;
  horarios: FranjaHoraria[] | null;
}

export interface OfertaProxima {
  proximo: { ciclo: number; cuatrimestre: Cuatrimestre } | null;
  /** La carrera propia para los textos (por defecto «Sistemas»). */
  carrera?: string;
  sugerencias: SugerenciaOferta[];
}

/**
 * Materias que ya podés cursar (correlativas de Sistemas, según el motor) y que Sistemas NO dicta el próximo cuatrimestre
 * pero otra carrera sí: por ejemplo, en el 1C, AM II (Sistemas 1C) con Electrónica en el 2C.
 */
export function ofertaProximoCuatrimestre(e: { items: readonly ItemLista[]; cal: ConsultaCalendario; hoy: Fecha; oferta: ArchivoOferta | null }): OfertaProxima {
  const p = proximoCuatrimestre(e.cal, e.hoy);
  const proximo = p ? { ciclo: p.ciclo, cuatrimestre: p.cuatrimestre } : null;
  const carrera = e.oferta?.carreraPropia ?? CARRERA_POR_DEFECTO;
  if (!proximo || !e.oferta) return { proximo, carrera, sugerencias: [] };
  const sugerencias: SugerenciaOferta[] = [];
  for (const i of e.items) {
    if (i.clase !== 'materia' || !cumpleFiltro(i, 'habilitadas')) continue;
    // Sin régimen conocido no se puede decir que Sistemas no la dé: no se sugiere
    const propio = i.resumen.regimen;
    if (propio === null || dictaEn(propio, proximo.cuatrimestre)) continue;
    for (const o of e.oferta.ofertas) {
      if (o.materiaId !== i.id || !dictaEn(o.cuatrimestre, proximo.cuatrimestre)) continue;
      const carrera = e.oferta.carreras.find(c => c.id === o.carrera);
      sugerencias.push({ materiaId: i.id, nombre: i.nombre, carrera: nombreCorto(carrera?.nombre ?? o.carrera), cuatrimestre: o.cuatrimestre, horarios: o.horarios });
    }
  }
  return { proximo, carrera, sugerencias };
}

const cuando = (c: CuatrimestreOferta) => (c === 'anual' ? 'anual (desde el 1C)' : `en el ${c}`);

/** «Podrías cursar Análisis Matemático II en el 2C con Electrónica (a confirmar).» */
export function textoSugerencia(s: SugerenciaOferta): string {
  return `Podrías cursar ${s.nombre} ${cuando(s.cuatrimestre)} con ${s.carrera} (a confirmar).`;
}

/** Un solo mensaje del día que resume las sugerencias del próximo cuatrimestre. Su id cambia por cuatrimestre. */
export function mensajeOferta(r: OfertaProxima): Mensaje | null {
  if (!r.proximo || r.sugerencias.length === 0) return null;
  const id = `otra-carrera-${r.proximo.ciclo}-${r.proximo.cuatrimestre.toLowerCase()}`;
  const propia = r.carrera ?? CARRERA_POR_DEFECTO;
  const cierre = `Es a confirmar: preguntá en la facultad. Valen las correlativas de ${propia}.`;
  const accion = { texto: 'Ver habilitadas', destino: 'habilitadas' as const };
  if (r.sugerencias.length === 1) {
    const s = r.sugerencias[0]!;
    return {
      id,
      titulo: `Podrías cursar ${s.nombre} ${cuando(s.cuatrimestre)} con ${s.carrera}`,
      texto: `${propia} no la da en el ${r.proximo.cuatrimestre}, pero ${s.carrera} sí. ${cierre}`,
      accion,
    };
  }
  return {
    id,
    titulo: `Podrías adelantar ${r.sugerencias.length} materias en el ${r.proximo.cuatrimestre} con otra carrera`,
    texto: `${unir(r.sugerencias.map(s => `${s.nombre} con ${s.carrera}`))}. ${cierre}`,
    accion,
  };
}
