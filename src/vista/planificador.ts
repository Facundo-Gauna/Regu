// Planificar («qué pasa si»): aplica resultados hipotéticos a una copia de los datos y compara contra los reales.
// Puro: nunca modifica ni guarda la entrada. Las correlativas las decide el motor (`evaluar`).

import { aplicarCalendarioUsuario, ConsultaCalendario, evaluar, type Calendario, type DatosUsuario, type EstadoMateria, type Fecha, type Id, type Plan, type ResumenMateria } from '../motor/index.ts';
import { sumarAnios, sumarDias } from '../motor/fechas.ts';
import { fijarEstado } from '../datos/acciones.ts';
import { periodoFijo, type Periodo } from './periodo.ts';
import { superposicionesVigentes, type Superposicion } from './horarios.ts';

export type ResultadoHipotetico = 'cursada-regular' | 'promocion' | 'final-aprobado';

export interface Hipotesis {
  materiaId: Id;
  resultado: ResultadoHipotetico;
}

export interface Cambio {
  id: Id;
  nombre: string;
  nivel: number | null;
  /** Materias del planteo que figuran entre sus correlativas. */
  gracias: Id[];
}

export interface AvanceTitulo {
  id: Id;
  nombre: string;
  tipo: 'intermedio' | 'final';
  antes: { aprobadas: number; total: number; completo: boolean };
  despues: { aprobadas: number; total: number; completo: boolean };
}

export interface Planificacion {
  /** Fecha en que se evalúa el planteo. */
  fecha: Fecha;
  /** La fecha no está en el calendario: se estimó. */
  estimada: boolean;
  habilitaCursar: Cambio[];
  habilitaRendir: Cambio[];
  pierdeCursar: Cambio[];
  pierdeRendir: Cambio[];
  titulos: AvanceTitulo[];
  hayCambios: boolean;
  /** Cursadas vigentes (las de verdad, no las planteadas) cuyos horarios se pisan. */
  superposiciones: Superposicion[];
}

/** Inicio del próximo cuatrimestre después de `hoy`. Sin dato en el calendario, se estima con el del año anterior. */
export function proximoInicio(calendario: Calendario, hoy: Fecha, datos?: DatosUsuario): { fecha: Fecha; estimada: boolean } {
  const cal = new ConsultaCalendario(aplicarCalendarioUsuario(calendario, datos?.calendario)).cal;
  const inicios = cal.cuatrimestres.map(q => q.inicio).sort((a, b) => a.localeCompare(b));
  const conocido = inicios.find(f => f > hoy);
  if (conocido) return { fecha: conocido, estimada: false };
  const estimado = inicios.map(f => sumarAnios(f, 1)).find(f => f > hoy);
  return { fecha: estimado ?? sumarDias(hoy, 1), estimada: true };
}

/** Qué resultados tiene sentido plantear según el estado de hoy. Las aprobadas no se plantean. */
export function opcionesPara(estado: EstadoMateria): ResultadoHipotetico[] {
  if (estado === 'aprobada') return [];
  if (estado === 'regular') return ['final-aprobado'];
  return ['cursada-regular', 'promocion', 'final-aprobado'];
}

function periodoPara(cal: ConsultaCalendario, item: Parameters<typeof periodoFijo>[0], fecha: Fecha): { ciclo: number; cuatrimestre: Periodo } {
  const ciclo = cal.cicloDe(fecha);
  const fijo = periodoFijo(item);
  if (fijo) return { ciclo, cuatrimestre: fijo };
  const q = cal.cal.cuatrimestres.filter(x => x.ciclo === ciclo && x.inicio <= fecha).sort((a, b) => a.inicio.localeCompare(b.inicio)).at(-1);
  return { ciclo, cuatrimestre: q?.cuatrimestre ?? (fecha.slice(5) <= '07-31' ? '1C' : '2C') };
}

/** Aplica los resultados hipotéticos sobre una copia. Devuelve datos nuevos; la entrada queda igual. */
export function aplicarHipotesis(plan: Plan, calendario: Calendario, datos: DatosUsuario, hipotesis: readonly Hipotesis[], fecha: Fecha, hoy: Fecha): DatosUsuario {
  let copia = structuredClone(datos);
  const cal = new ConsultaCalendario(aplicarCalendarioUsuario(calendario, datos.calendario));
  // El resultado se da el día anterior a la fecha evaluada (nunca antes de hoy)
  const dia = sumarDias(fecha, -1) < hoy ? hoy : sumarDias(fecha, -1);
  const items = [...plan.materias, ...plan.electivas];
  for (const h of hipotesis) {
    const p = periodoPara(cal, items.find(i => i.id === h.materiaId), dia);
    if (h.resultado === 'cursada-regular') copia = fijarEstado(copia, h.materiaId, { estado: 'regular', fecha: dia, ...p });
    else if (h.resultado === 'promocion') copia = fijarEstado(copia, h.materiaId, { estado: 'aprobada', forma: 'directa', nota: null, fecha: dia, ...p });
    else copia = fijarEstado(copia, h.materiaId, { estado: 'aprobada', forma: 'final', nota: null, fecha: dia, cierre: dia, ...p });
  }
  return copia;
}

function correlativasDe(plan: Plan, id: Id, para: 'cursar' | 'rendir'): Id[] | 'todas' {
  const m = [...plan.materias, ...plan.electivas].find(x => x.id === id);
  if (!m) return [];
  return para === 'cursar' ? [...m.correlativas.cursar.regularizadas, ...m.correlativas.cursar.aprobadas] : m.correlativas.rendir.aprobadas;
}

function diferencias(plan: Plan, antes: ResumenMateria[], despues: ResumenMateria[], planteadas: ReadonlySet<Id>, para: 'cursar' | 'rendir') {
  const previo = new Map(antes.map(m => [m.id, m[para].puede]));
  const habilita: Cambio[] = [];
  const pierde: Cambio[] = [];
  for (const m of despues) {
    if (planteadas.has(m.id)) continue;
    const ya = previo.get(m.id) ?? false;
    if (ya === m[para].puede) continue;
    const corr = correlativasDe(plan, m.id, para);
    const gracias = [...planteadas].filter(id => corr === 'todas' || corr.includes(id));
    (m[para].puede ? habilita : pierde).push({ id: m.id, nombre: m.nombre, nivel: m.nivel, gracias });
  }
  return { habilita, pierde };
}

/**
 * ¿Qué pasa si…? Evalúa tus datos y los datos con los resultados hipotéticos en la misma fecha
 * (por defecto, el inicio del próximo cuatrimestre) y devuelve la diferencia.
 */
export function planificar(plan: Plan, calendario: Calendario, datos: DatosUsuario, hipotesis: readonly Hipotesis[], hoy: Fecha, fecha?: Fecha): Planificacion {
  const objetivo = fecha ? { fecha, estimada: false } : proximoInicio(calendario, hoy, datos);
  const real = evaluar(plan, calendario, datos, objetivo.fecha);
  const supuesto = evaluar(plan, calendario, aplicarHipotesis(plan, calendario, datos, hipotesis, objetivo.fecha, hoy), objetivo.fecha);
  const planteadas = new Set(hipotesis.map(h => h.materiaId));
  const cursar = diferencias(plan, real.materias, supuesto.materias, planteadas, 'cursar');
  const rendir = diferencias(plan, real.materias, supuesto.materias, planteadas, 'rendir');
  const titulos = supuesto.titulos.map(t => {
    const r = real.titulos.find(x => x.id === t.id)!;
    return {
      id: t.id,
      nombre: t.nombre,
      tipo: t.tipo,
      antes: { aprobadas: r.materias.aprobadas, total: r.materias.total, completo: r.completo },
      despues: { aprobadas: t.materias.aprobadas, total: t.materias.total, completo: t.completo },
    };
  });
  const hayCambios = cursar.habilita.length + cursar.pierde.length + rendir.habilita.length + rendir.pierde.length > 0
    || titulos.some(t => t.antes.aprobadas !== t.despues.aprobadas || t.antes.completo !== t.despues.completo);
  return {
    fecha: objetivo.fecha,
    estimada: objetivo.estimada,
    habilitaCursar: cursar.habilita,
    habilitaRendir: rendir.habilita,
    pierdeCursar: cursar.pierde,
    pierdeRendir: rendir.pierde,
    titulos,
    hayCambios,
    superposiciones: superposicionesVigentes(datos, id => [...plan.materias, ...plan.electivas].find(x => x.id === id)?.nombre ?? id, new ConsultaCalendario(aplicarCalendarioUsuario(calendario, datos.calendario)).cicloDe(hoy)),
  };
}
