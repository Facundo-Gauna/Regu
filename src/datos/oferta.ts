// Oferta de otras carreras (S5 y S6): qué materias del plan propio (ISI) se dictan también en otra carrera,
// en qué cuatrimestre y con qué horario. Es un dato de referencia de solo lectura: no toca el perfil ni el backup.
// El cuatrimestre de ISI no se guarda acá: sale del régimen del plan ISI.

import type { FranjaHoraria, Id, Plan } from '../motor/tipos.ts';
import { validarOferta } from './validar.ts';

export type CuatrimestreOferta = '1C' | '2C' | 'anual';

export interface CarreraOferta {
  id: Id;
  nombre: string;
  /** Año del plan de esa carrera del que sale el cuatrimestre. */
  planAnio: number;
}

export interface OfertaMateria {
  /** Materia del plan propio (ISI). */
  materiaId: Id;
  /** Id de una de las `carreras` del archivo. */
  carrera: Id;
  /** Nombre tal como figura en el plan de la otra carrera. */
  nombreEnCarrera: string;
  cuatrimestre: CuatrimestreOferta;
  /** De dónde sale el cuatrimestre: el plan de la otra carrera o la grilla de horarios. */
  origen: 'plan' | 'grilla';
  /** Horario semanal aproximado (puede cambiar). `null` = sin conocer: nunca se inventa. */
  horarios: FranjaHoraria[] | null;
  /** Dudas de la transcripción. Datos no oficiales: siempre «a confirmar». */
  verificar: string[];
}

export interface ArchivoOferta {
  schemaVersion: 1;
  tipo: 'oferta';
  id: Id;
  planId: Id;
  versionDatos: number;
  ciclo: number;
  fuente: string[];
  nota: string;
  carreras: CarreraOferta[];
  ofertas: OfertaMateria[];
  /** Solo en memoria (no está en el archivo): cómo se nombra la carrera propia del plan activo en los textos. */
  carreraPropia?: string;
}

export type ResultadoOferta = { ok: true; oferta: ArchivoOferta; avisos: string[] } | { ok: false; errores: string[] };

/** Valida la oferta contra el plan; si tiene errores no se usa (como el plan, PLAN-3). */
export function cargarOferta(entrada: unknown, plan: Plan | null): ResultadoOferta {
  if (!plan) return { ok: false, errores: ['Oferta: no hay plan válido para comprobarla'] };
  const v = validarOferta(entrada, plan);
  if (v.errores.length) return { ok: false, errores: v.errores.map(e => `Oferta: ${e}`) };
  return { ok: true, oferta: entrada as ArchivoOferta, avisos: v.avisos.map(a => `Oferta: ${a}`) };
}
