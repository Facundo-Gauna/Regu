// Registro de planes (T4): cada plan con sus reglas de cátedra y su oferta, validados por separado.
// - Un plan inválido se excluye (sus errores quedan en `excluidos`) y no rompe a los demás.
// - Reglas u oferta inválidas se descartan con un aviso; el plan se queda.
// - El calendario es compartido: si es inválido no hay datos con los que calcular (`errores`).
// Este módulo es puro (no importa JSON): src/app/registro-planes.ts arma el registro real con los archivos.

import type { Calendario, Plan, ReglaCursada } from '../motor/tipos.ts';
import type { ArchivoOferta } from './oferta.ts';
import { validarCalendario, validarOferta, validarPlan, validarReglas } from './validar.ts';

export const PLAN_POR_DEFECTO = 'utn-frvm-isi-2023';

/** Una entrada del registro: los archivos tal como se leyeron (sin validar). */
export interface EntradaPlan {
  id: string;
  plan: unknown;
  reglas?: unknown;
  oferta?: unknown;
}

export interface PlanRegistrado {
  id: string;
  plan: Plan;
  reglas: ReglaCursada[];
  /** null si el plan no tiene oferta de otras carreras (o estaba rota). */
  oferta: ArchivoOferta | null;
  /** Notas del plan (`Plan: …`) y de lo descartado de sus reglas. */
  avisos: string[];
  /** Notas de la oferta de otras carreras (aparte: no se mezclan con las notas de la transcripción del plan). */
  avisosOferta: string[];
}

export interface Registro {
  calendario: Calendario | null;
  planes: PlanRegistrado[];
  /** Planes que no pasaron la validación, con sus errores. */
  excluidos: { id: string; errores: string[] }[];
  /** Errores del calendario compartido (sin calendario no hay referencia). */
  errores: string[];
  /** Avisos del calendario y de lo descartado (reglas u oferta). */
  avisos: string[];
}

export function crearRegistro(entradas: EntradaPlan[], calendarioJson: unknown): Registro {
  const vc = validarCalendario(calendarioJson);
  const errores = vc.errores.map(e => `Calendario: ${e}`);
  const avisos = vc.avisos.map(a => `Calendario: ${a}`);
  const planes: PlanRegistrado[] = [];
  const excluidos: Registro['excluidos'] = [];

  for (const e of entradas) {
    const vp = validarPlan(e.plan);
    const idPlan = (e.plan as { id?: unknown } | null)?.id;
    const err = vp.errores.map(x => `Plan ${e.id}: ${x}`);
    if (!vp.errores.length && idPlan !== e.id) err.push(`Plan ${e.id}: el id del archivo ('${String(idPlan)}') no coincide con el del registro`);
    if (planes.some(p => p.id === e.id)) err.push(`Plan ${e.id}: id repetido en el registro`);
    if (err.length) {
      excluidos.push({ id: e.id, errores: err });
      continue;
    }
    const plan = e.plan as Plan;
    const propios = vp.avisos.map(a => `Plan: ${a}`);
    const propiosOferta: string[] = [];
    let reglas: ReglaCursada[] = [];
    if (e.reglas !== undefined) {
      const vr = validarReglas(e.reglas, plan);
      if (vr.errores.length) propios.push(`Plan ${e.id}: se descartaron las reglas de cátedra por errores (${vr.errores.slice(0, 3).join('; ')})`);
      else reglas = (e.reglas as { reglas: ReglaCursada[] }).reglas;
    }
    let oferta: ArchivoOferta | null = null;
    if (e.oferta !== undefined) {
      const vo = validarOferta(e.oferta, plan);
      if (vo.errores.length) propiosOferta.push(`Plan ${e.id}: se descartó la oferta de otras carreras por errores (${vo.errores.slice(0, 3).join('; ')})`);
      else {
        oferta = e.oferta as ArchivoOferta;
        propiosOferta.push(...vo.avisos.map(a => `Oferta ${e.id}: ${a}`));
      }
    }
    planes.push({ id: e.id, plan, reglas, oferta, avisos: propios, avisosOferta: propiosOferta });
  }
  return { calendario: errores.length ? null : (calendarioJson as Calendario), planes, excluidos, errores, avisos };
}

export type ReferenciaPlan =
  | { ok: true; planId: string; plan: Plan; calendario: Calendario; reglas: ReglaCursada[]; oferta: ArchivoOferta | null; avisos: string[]; avisosOferta: string[] }
  | { ok: false; errores: string[] };

/**
 * La referencia del plan guardado en el perfil. `planId` vacío o desconocido cae al plan por defecto con un aviso
 * (no se reescribe nada de lo guardado). Sin calendario o sin el plan por defecto válido no hay referencia.
 */
export function referenciaDe(registro: Registro, planId: string | undefined, defecto: string = PLAN_POR_DEFECTO): ReferenciaPlan {
  if (!registro.calendario) return { ok: false, errores: registro.errores };
  const errExcluidos = registro.excluidos.flatMap(x => x.errores);
  let elegido = planId ? registro.planes.find(p => p.id === planId) : undefined;
  // Un plan incluido pero excluido por datos inválidos no cae en silencio al de por defecto: se muestran sus errores.
  const roto = planId ? registro.excluidos.find(x => x.id === planId) : undefined;
  if (!elegido && roto) return { ok: false, errores: roto.errores };
  const avisos: string[] = [];
  if (!elegido) {
    elegido = registro.planes.find(p => p.id === defecto);
    if (!elegido) return { ok: false, errores: errExcluidos.length ? errExcluidos : [`Plan ${defecto}: no está en el registro`] };
    if (planId !== undefined) {
      avisos.push(planId ? `Tu perfil es del plan '${planId}', que Regu todavía no tiene: se usa '${elegido.id}'` : `Tu perfil no indica el plan: se usa '${elegido.id}'`);
    }
  }
  // Mismo orden que antes del multi-plan: notas del plan y después las del calendario.
  avisos.push(...elegido.avisos, ...registro.avisos);
  return { ok: true, planId: elegido.id, plan: elegido.plan, calendario: registro.calendario, reglas: elegido.reglas, oferta: elegido.oferta, avisos, avisosOferta: [...elegido.avisosOferta] };
}

/** La regla de cátedra de esa materia y ciclo en las reglas del plan dado (no en las de otro). */
export function reglaDePlan(registro: Registro, planId: string | undefined, materiaId: string, ciclo: number): ReglaCursada | undefined {
  const ref = referenciaDe(registro, planId);
  return ref.ok ? ref.reglas.find(r => r.materiaId === materiaId && r.ciclo === ciclo) : undefined;
}

/** Lo que necesita el backup para elegir el plan por su id sin conocer el registro. */
export interface CatalogoPlanes {
  porDefecto?: Plan;
  buscar(id: string): Plan | undefined;
}

export function catalogoDe(registro: Registro, defecto: string = PLAN_POR_DEFECTO): CatalogoPlanes {
  return {
    porDefecto: registro.planes.find(p => p.id === defecto)?.plan,
    buscar: id => registro.planes.find(p => p.id === id)?.plan,
  };
}
