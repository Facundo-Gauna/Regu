// El contexto de un aviso de «dato mal», armado desde el plan, y cómo se retoma el borrador. Puro (se prueba en Node).
// «Lo que Regu muestra hoy» sale de los datos de Regu: nunca de las notas, el historial ni lo que cargó la persona.

import type { Cursada, Plan, ReglaCursada } from '../motor/tipos.ts';
import { etiquetaRegimen } from './estados.ts';
import { MINIMO_PARTE_GENERAL } from './estructura.ts';
import { CONTEXTO_MAX, MOTIVOS_POR_DATO, contextoDesde, type AvisoRef, type ContextoFeedback, type DatoAviso, type MotivoFeedback, type TipoFeedback } from './feedback.ts';
import { formatearNota, seguimientoCursada } from './seguimiento.ts';

export interface Borrador {
  tipo: TipoFeedback;
  mensaje: string;
  incluirTecnico: boolean;
  /** El botón desde donde se escribió: es parte del mensaje aunque se retome desde Más. */
  aviso?: AvisoRef | undefined;
  /** Tipo de dato elegido a mano, cuando el botón no lo traía. */
  dato?: DatoAviso | undefined;
  motivo?: MotivoFeedback | undefined;
  /** Borradores de versiones anteriores: el contexto ya armado. */
  contexto?: ContextoFeedback | undefined;
}

const itemDe = (plan: Plan, id: string | undefined) =>
  [...plan.materias, ...plan.electivas, ...plan.requisitos, ...plan.paquetesElectivas].find(x => x.id === id);

function correlativas(plan: Plan, id: string): string | undefined {
  const c = [...plan.materias, ...plan.electivas, ...plan.requisitos].find(x => x.id === id)?.correlativas;
  if (!c) return undefined;
  const lista = (ids: string[]) => ids.map(i => itemDe(plan, i)?.nombre ?? i).join(', ') || 'ninguna';
  const rendir = c.rendir.aprobadas === 'todas' ? 'todas' : lista(c.rendir.aprobadas);
  return `Regular: ${lista(c.cursar.regularizadas)}. Aprobada: ${lista(c.cursar.aprobadas)}. Rendir: ${rendir}`;
}

const horas = (h: number | null) => (h === null ? 'horas sin especificar' : `${h} h`);

function electivas(plan: Plan, id: string | undefined): string {
  const electiva = plan.electivas.find(e => e.id === id);
  if (electiva) return `Horas: ${electiva.horas ?? 'sin especificar'}`;
  return plan.paquetesElectivas.map(p => `${p.nombre}: ${horas(p.horasExigidas)}`).join(' · ');
}

const dudas = (plan: Plan, id: string | undefined) => itemDe(plan, id)?.verificar?.join(' · ');

export function valorActual(dato: DatoAviso | undefined, plan: Plan, materiaId: string | undefined, notas?: string): string | undefined {
  switch (dato) {
    case 'correlativas': return materiaId ? correlativas(plan, materiaId) : undefined;
    case 'cuatrimestre': {
      const item = [...plan.materias, ...plan.electivas].find(x => x.id === materiaId);
      return item && etiquetaRegimen(item.regimen);
    }
    case 'horario': return undefined; // los horarios cargados son de la persona
    case 'notas': return notas;
    case 'electivas': return electivas(plan, materiaId) || undefined;
    case 'titulo': return plan.titulos.map(t => t.nombre).join(' · ') || undefined;
    default: return dudas(plan, materiaId) || undefined;
  }
}

/** Las notas para aprobar que Regu está mostrando en esa cursada; si las fijó la persona, no se mandan. */
export function notasQueMuestra(cursada: Cursada | undefined, regla: ReglaCursada | undefined, materiaId?: string): string | undefined {
  if (!cursada) return regla?.resumen;
  const s = seguimientoCursada(cursada, regla, materiaId);
  const porDefecto = { general: 'regla general', basicas: 'lo común en las básicas', plantilla: 'de la plantilla' } as const;
  if (s.origenUmbrales !== 'usuario' && s.origenUmbrales !== 'planificacion') {
    const origen = porDefecto[s.origenUmbrales];
    return `Promocionar ${formatearNota(s.umbrales.promocion)} · Regularizar ${formatearNota(s.umbrales.regular)} (${origen})`;
  }
  if (regla) return regla.resumen;
  return cursada.estructura?.minimoParte === undefined ? `Cada parte: ${MINIMO_PARTE_GENERAL} (valor por defecto)` : undefined;
}

/** El contexto que viaja: carrera, plan, materia, tipo de dato, lo que se muestra y el motivo. */
export function armarContexto(plan: Plan, aviso: AvisoRef, elegido: { dato?: DatoAviso | undefined; motivo?: MotivoFeedback | undefined }, notas?: string): ContextoFeedback {
  const dato = aviso.dato ?? elegido.dato;
  const base = contextoDesde({ ...aviso, dato }, id => itemDe(plan, id)?.nombre)!;
  const actual = valorActual(dato, plan, aviso.materiaId, notas)?.slice(0, CONTEXTO_MAX);
  const motivo = dato && elegido.motivo && MOTIVOS_POR_DATO[dato].includes(elegido.motivo) ? elegido.motivo : undefined;
  return {
    ...base,
    carrera: plan.carrera.nombre,
    plan: String(plan.anioPlan),
    ...(actual ? { actual } : {}),
    ...(motivo ? { motivo } : {}),
  };
}

const mismoAviso = (a: AvisoRef, b: AvisoRef) => a.titulo === b.titulo && a.materiaId === b.materiaId && a.dato === b.dato;

/**
 * Con qué arranca «Contanos». Si se llega desde un botón distinto al del borrador, gana el aviso nuevo (con sus motivos)
 * y lo que ya estaba escrito no se pierde.
 */
export function retomarBorrador(guardado: Borrador | null, llegada: AvisoRef | undefined): Borrador {
  if (!llegada) return guardado ?? { tipo: 'otro', mensaje: '', incluirTecnico: true };
  if (guardado?.aviso && mismoAviso(guardado.aviso, llegada)) return guardado;
  return { tipo: 'regla', mensaje: guardado?.mensaje ?? '', incluirTecnico: guardado?.incluirTecnico ?? true, aviso: llegada };
}
