// Datos de referencia del plan activo (plan, reglas, oferta y calendario), tomados del registro de planes.
// Se validan al arrancar (PLAN-3): si hay errores, no se cargan y la app lo muestra en lugar de calcular con datos rotos.

import type { ReferenciaPlan } from '../datos/planes.ts';
import { referenciaDePlan } from './registro-planes.ts';

export type Referencia = ReferenciaPlan;

/** `planId` es el del perfil; sin perfil (undefined) se usa el plan por defecto. */
export function cargarReferencia(planId?: string): Referencia {
  return referenciaDePlan(planId);
}
