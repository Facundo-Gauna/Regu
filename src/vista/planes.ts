// Lógica pura de la elección de plan (bienvenida e importación), sin depender del registro real.

import type { PlanRegistrado } from '../datos/planes.ts';

type PlanConNombre = Pick<PlanRegistrado, 'id'> & { plan: Pick<PlanRegistrado['plan'], 'anioPlan'> & { carrera: { nombre: string } } };

/** «Ingeniería Electrónica · Plan 2023»; sin registrar, undefined. */
export function nombreDePlan(planes: PlanConNombre[], id: string): string | undefined {
  const p = planes.find(e => e.id === id);
  return p ? `${p.plan.carrera.nombre} · Plan ${p.plan.anioPlan}` : undefined;
}

/** Aviso al importar el backup de otro plan registrado: cambia la carrera. Null si es el mismo plan o no hay perfil actual. */
export function avisoCambioDeCarrera(planes: PlanConNombre[], backupId: string, actualId: string | undefined): string | null {
  if (!actualId || !backupId || backupId === actualId) return null;
  const del = nombreDePlan(planes, backupId) ?? backupId;
  const actual = nombreDePlan(planes, actualId) ?? actualId;
  return `Este backup es de ${del} y ahora usás ${actual}: al importarlo cambia tu carrera`;
}

/** El plan de la bienvenida: el elegido, si no el de por defecto, si no el primero. */
export function planDeBienvenida<T extends { id: string }>(planes: T[], elegidoId: string, porDefecto: string): T | undefined {
  return planes.find(p => p.id === elegidoId) ?? planes.find(p => p.id === porDefecto) ?? planes[0];
}

/** Lo que recibe crearPerfil (planId, calendarioId, año): el planId es siempre el del plan elegido. Null si no hay plan. */
export function argumentosPerfil(planes: { id: string }[], elegidoId: string, porDefecto: string, calendarioId: string, anioIngreso: number): [string, string, number] | null {
  const p = planDeBienvenida(planes, elegidoId, porDefecto);
  return p ? [p.id, calendarioId, anioIngreso] : null;
}
