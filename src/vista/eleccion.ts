// Las cuatro opciones para cargar una materia (cursando, regular, libre, aprobada) y las fechas que se deducen solas.
// Se pregunta lo mínimo: el año, el cuatrimestre solo si el plan no lo fija, y la fecha solo si el calendario no la sabe.

import type { ConsultaCalendario, Cursada, Fecha } from '../motor/index.ts';
import type { EstadoElegido } from '../datos/acciones.ts';
import { finDeCursada } from './cierres.ts';

export type OpcionEstado = 'cursando' | 'regular' | 'libre' | 'aprobada';
export type FormaElegida = 'directa' | 'final' | 'equivalencia';

export const OPCIONES_ESTADO: { valor: OpcionEstado; etiqueta: string }[] = [
  { valor: 'cursando', etiqueta: 'Cursando' },
  { valor: 'regular', etiqueta: 'Regular' },
  { valor: 'libre', etiqueta: 'Libre' },
  { valor: 'aprobada', etiqueta: 'Aprobada' },
];

/** Una frase por opción, para la ayuda (no se muestra si no se pide). */
export const AYUDA_ESTADO: Record<OpcionEstado, string> = {
  cursando: 'La estás cursando ahora.',
  regular: 'Terminaste la cursada y te queda rendir el final.',
  libre: 'La cursaste pero no alcanzaste la regularidad: hay que volver a cursarla.',
  aprobada: 'Ya la tenés: por promoción (sin final) o rindiendo el final.',
};

export interface Cierre {
  fecha: Fecha;
  /** true si el calendario no trae ese período y la fecha se dedujo de otro año. */
  estimada: boolean;
}

/**
 * Cuándo cerró una cursada: el fin del período según el calendario, con tope en hoy (si se declara antes de que termine).
 * Si el calendario no trae ese año, se usa el mismo día de otro año que sí esté. Las anuales cierran con el 2.º cuatrimestre.
 */
export function cierreDe(cal: ConsultaCalendario, ciclo: number, cuatrimestre: Cursada['cuatrimestre'], hoy: Fecha): Cierre | null {
  const tope = (f: Fecha) => (f < hoy ? f : hoy);
  const fin = finDeCursada(cal, ciclo, cuatrimestre);
  if (fin) return { fecha: tope(fin.fecha), estimada: false };
  const buscado = cuatrimestre === 'anual' ? '2C' : cuatrimestre;
  const otro = cal.cal.cuatrimestres.find(q => q.cuatrimestre === buscado);
  if (!otro) return null;
  return { fecha: tope(`${ciclo}${otro.fin.slice(4)}`), estimada: true };
}

export interface EntradaEstado {
  opcion: OpcionEstado;
  forma?: FormaElegida;
  ciclo: number | null;
  cuatrimestre: Cursada['cuatrimestre'];
  /** Fecha que eligió la persona: la del final o la equivalencia, o una corrección del cierre. */
  fecha?: Fecha;
  /** Texto tal cual lo escribió (puede estar vacío). */
  nota?: string;
  faltaActa?: boolean;
  /** Regular con la práctica promocionada. */
  practica?: boolean;
  /** Hay una cursada en curso: se cierra esa y no hace falta el año. */
  hayAbierta?: boolean;
}

const leerNota = (s: string | undefined): number | null | 'mal' => {
  const t = (s ?? '').trim();
  if (!t) return null;
  return /^\d+$/.test(t) && Number(t) >= 6 && Number(t) <= 10 ? Number(t) : 'mal';
};

/** Traduce lo elegido a un cambio de datos, o explica qué falta. */
export function armarEstado(cal: ConsultaCalendario, hoy: Fecha, e: EntradaEstado): { estado: EstadoElegido } | { error: string } {
  const ciclo = e.ciclo;
  const periodoValido = ciclo !== null && Number.isInteger(ciclo) && ciclo >= 1990 && ciclo <= 2200;
  const pideAnio = !e.hayAbierta && (e.opcion !== 'aprobada' || e.forma === 'directa');
  if (pideAnio && !periodoValido) return { error: 'Indicá el año en que la cursaste (por ejemplo, 2026)' };
  const periodo = periodoValido ? { ciclo: ciclo!, cuatrimestre: e.cuatrimestre } : {};
  const cierre = () => e.fecha || (periodoValido ? cierreDe(cal, ciclo!, e.cuatrimestre, hoy)?.fecha : undefined) || hoy;

  switch (e.opcion) {
    case 'cursando':
      if (!periodoValido) return { error: 'Indicá el año' };
      return { estado: { estado: 'cursando', ciclo: ciclo!, cuatrimestre: e.cuatrimestre } };
    case 'regular':
    case 'libre':
      return { estado: { estado: e.opcion, ciclo: ciclo ?? 0, cuatrimestre: e.cuatrimestre, fecha: cierre(), ...(e.opcion === 'regular' && e.practica ? { practica: true } : {}) } };
    case 'aprobada': {
      const nota = leerNota(e.nota);
      if (nota === 'mal') return { error: 'La nota de una materia aprobada va de 6 a 10' };
      const forma = e.forma ?? 'directa';
      if (forma === 'final') {
        if (nota === null) return { error: 'Indicá la nota del final' };
        if (!e.fecha) return { error: 'Indicá la fecha del final' };
        const c = periodoValido ? cierreDe(cal, ciclo!, e.cuatrimestre, e.fecha)?.fecha : undefined;
        return { estado: { estado: 'aprobada', forma, nota, fecha: e.fecha, ...periodo, ...(c ? { cierre: c } : {}) } };
      }
      if (forma === 'equivalencia') return { estado: { estado: 'aprobada', forma, nota, fecha: e.fecha || hoy } };
      return { estado: { estado: 'aprobada', forma, nota, fecha: cierre(), ...periodo, ...(e.faltaActa ? { faltaActa: true } : {}) } };
    }
  }
}
