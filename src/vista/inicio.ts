// Modelo de la pantalla de Inicio: qué le conviene hacer al usuario ahora.

import type { ConsultaCalendario, Cuatrimestre, Cursada, DatosUsuario, EstudianteRegular, Fecha, PeriodoExamen, Plan, Resumen } from '../motor/index.ts';
import { sumarAnios, sumarDias } from '../motor/fechas.ts';
import { diasEntre, fechaLista } from './formato.ts';
import { cursadasPorCerrar, type CursadaPorCerrar } from './cierres.ts';
import { aItem, cumpleFiltro, enCurso, listarItems, type ItemLista } from './materias.ts';
import type { Icono, Tono } from './estados.ts';
import type { ReglaCursada } from '../motor/tipos.ts';
import { resumenCorto, seguimientoCursada } from './seguimiento.ts';
import { efectivas, exigencias } from './opciones.ts';
import { evaluacionesAgenda, sinCalladas, type Callada, type EvaluacionFechada } from './evaluaciones-agenda.ts';
import { superposicionesVigentes, type Superposicion } from './horarios.ts';

export interface ProximoCuatrimestre {
  ciclo: number;
  cuatrimestre: Cuatrimestre;
  /** null si no se puede estimar. */
  inicio: Fecha | null;
  /** true si el calendario no trae este cuatrimestre y las fechas se estimaron. */
  estimado: boolean;
  ventana: { desde: Fecha; hasta: Fecha; estimada: boolean } | null;
}

/** Primer cuatrimestre que todavía no empezó. Si el calendario no llega tan lejos, se estima sumando un año al mismo cuatrimestre del año anterior. */
export function proximoCuatrimestre(cal: ConsultaCalendario, hoy: Fecha): ProximoCuatrimestre | null {
  const lista = [...cal.cal.cuatrimestres].sort((a, b) => a.inicio.localeCompare(b.inicio));
  const futuro = lista.find(q => q.inicio > hoy);
  if (futuro) {
    const v = cal.ventanaInscripcionCursado(futuro.ciclo, futuro.cuatrimestre);
    return { ciclo: futuro.ciclo, cuatrimestre: futuro.cuatrimestre, inicio: futuro.inicio, estimado: false, ventana: v ? { desde: v.desde, hasta: v.hasta, estimada: v.estimada } : null };
  }
  const ultimo = lista.at(-1);
  if (!ultimo) return null;
  const siguiente: { ciclo: number; cuatrimestre: Cuatrimestre } = ultimo.cuatrimestre === '2C' ? { ciclo: ultimo.ciclo + 1, cuatrimestre: '1C' } : { ciclo: ultimo.ciclo, cuatrimestre: '2C' };
  // Referencia: el mismo cuatrimestre del ciclo anterior, corrido un año.
  const ref = lista.find(q => q.ciclo === siguiente.ciclo - 1 && q.cuatrimestre === siguiente.cuatrimestre);
  const inicio = ref ? sumarAnios(ref.inicio, 1) : null;
  const antes = cal.cal.reglas?.inscripcionCursadoDiasAntes ?? 14;
  const despues = cal.cal.reglas?.inscripcionCursadoDiasDespues ?? 14;
  return { ...siguiente, inicio, estimado: true, ventana: inicio ? { desde: sumarDias(inicio, -antes), hasta: sumarDias(inicio, despues), estimada: true } : null };
}

export interface AvisoRiesgo {
  id: string;
  nombre: string;
  texto: string;
  gravedad: 'atencion' | 'urgente';
}

/** Una frase con la cifra que importa aparte, para resaltarla en pantalla sin armar HTML. */
export interface Frase {
  antes: string;
  cifra: string;
  despues: string;
}

/** La frase entera, como se lee. */
export const textoFrase = (f: Frase): string => `${f.antes}${f.cifra}${f.despues}`;

/** Lo más urgente para hacer hoy. Una sola cosa. */
export interface ProximaAccion {
  tipo: 'finales-abierta' | 'cursado-abierta' | 'finales-pronto' | 'registrar-mesa' | 'cargar-notas' | 'carrera-completa';
  titulo: string;
  /** Lo mismo que el título, dicho como una frase con la cifra resaltada. */
  frase: Frase;
  texto: string;
  destino: 'finales' | 'habilitadas' | 'cargar' | 'progreso';
  boton: string;
}

const DIAS_PRONTO = 30;

const contar = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`;
const materias = (n: number) => contar(n, 'materia', 'materias');
const promociones = (n: number) => contar(n, 'promoción', 'promociones');

/** Lo que mira «Lo próximo» del modelo de Inicio. */
export type DatosProxima = Pick<ModeloInicio, 'vacio' | 'porCerrar' | 'inscripcionesFinal' | 'rendir' | 'pendientesMesa' | 'proximo' | 'paraCursar' | 'proximoPeriodo' | 'cantidades' | 'hoy'>;

export function proximaAccion(m: DatosProxima): ProximaAccion | null {
  // Si hay cursadas por cerrar, «¿Cómo te fue?» ya está arriba de todo: no se compite con eso
  if (m.vacio || m.porCerrar.length > 0) return null;
  const rendir = m.rendir.length;
  const mesa = m.pendientesMesa.length;
  // Qué hay para rendir: las materias o, si no hay ninguna, las promociones que faltan pasar al acta
  const paraRendir = rendir ? { cifra: materias(rendir), despues: ' para rendir.' } : { cifra: promociones(mesa), despues: ' para registrar en una mesa.' };
  const textoRendir = rendir ? `Podés rendir ${materias(rendir)}.` : mesa === 1 ? 'Tenés una promoción para registrar en mesa.' : `Tenés ${promociones(mesa)} para registrar en mesa.`;
  const abierta = m.inscripcionesFinal[0];
  if (abierta && (rendir || mesa)) {
    const cierre = abierta.cierre === m.hoy ? 'hoy' : `el ${fechaLista(abierta.cierre, m.hoy)}`;
    return {
      tipo: 'finales-abierta',
      titulo: 'Inscripción a finales abierta',
      frase: { antes: 'La inscripción a finales está abierta: tenés ', ...paraRendir },
      texto: `${textoRendir} La última inscripción cierra ${cierre}.`,
      destino: 'finales',
      boton: 'Ver finales',
    };
  }
  const v = m.proximo?.ventana;
  if (v && v.desde <= m.hoy && m.hoy <= v.hasta && m.paraCursar.length) {
    return {
      tipo: 'cursado-abierta',
      titulo: `Inscribite a cursar${v.estimada ? ' (fecha estimada)' : ''}`,
      frase: { antes: v.estimada ? 'La inscripción a cursar debería estar abierta: tenés ' : 'La inscripción a cursar está abierta: tenés ', cifra: materias(m.paraCursar.length), despues: ' para anotarte.' },
      texto: `Hasta el ${fechaLista(v.hasta, m.hoy)}${v.estimada ? ' (fecha estimada)' : ''}. Tenés ${materias(m.paraCursar.length)} para anotarte.`,
      destino: 'habilitadas',
      boton: 'Ver cuáles',
    };
  }
  const abre = m.proximoPeriodo?.inscripcionDesde;
  if (abre && abre > m.hoy && (rendir || mesa)) {
    const dias = diasEntre(m.hoy, abre);
    if (dias <= DIAS_PRONTO) {
      return {
        tipo: 'finales-pronto',
        titulo: `Finales: la inscripción abre en ${dias} ${dias === 1 ? 'día' : 'días'}`,
        frase: dias === 1 ? { antes: '', cifra: 'Mañana', despues: ' abre la inscripción a finales.' } : { antes: 'En ', cifra: `${dias} días`, despues: ' abre la inscripción a finales.' },
        texto: `El ${fechaLista(abre, m.hoy)}. ${textoRendir}`,
        destino: 'finales',
        boton: 'Ver finales',
      };
    }
  }
  if (m.cantidades.cursando) {
    return {
      tipo: 'cargar-notas',
      titulo: '¿Te dieron alguna nota?',
      frase: { antes: 'Estás cursando ', cifra: materias(m.cantidades.cursando), despues: '. ¿Te dieron alguna nota?' },
      texto: `Estás cursando ${materias(m.cantidades.cursando)}.`,
      destino: 'cargar',
      boton: 'Cargar notas',
    };
  }
  if (mesa) {
    return {
      tipo: 'registrar-mesa',
      titulo: mesa === 1 ? 'Registrá tu promoción en una mesa' : 'Registrá tus promociones en una mesa',
      frase: { antes: 'Tenés ', cifra: promociones(mesa), despues: ' para registrar en una mesa.' },
      texto: m.pendientesMesa.map(i => i.nombre).join(', '),
      destino: 'finales',
      boton: 'Ver finales',
    };
  }
  const { aprobadas, total } = m.cantidades;
  if (total > 0 && aprobadas === total) {
    return {
      tipo: 'carrera-completa',
      titulo: 'Aprobaste todas las materias obligatorias',
      frase: total === 1
        ? { antes: 'Aprobaste ', cifra: 'la única materia', despues: ' obligatoria del plan.' }
        : { antes: 'Aprobaste las ', cifra: `${total} materias`, despues: ' obligatorias del plan.' },
      texto: 'Mirá el resumen de tu carrera en Progreso.',
      destino: 'progreso',
      boton: 'Ver progreso',
    };
  }
  return null;
}

/** El título de «Tu carrera» según cuánto aprobaste. No exagera: con 0 dice que falta arrancar. */
export function fraseCarrera(aprobadas: number, total: number): string {
  if (total <= 0) return 'Tu carrera';
  if (aprobadas <= 0) return 'Tu carrera, por arrancar';
  if (aprobadas >= total) return 'Tu carrera, completa';
  const r = aprobadas / total;
  if (r < 0.25) return 'Tu carrera, en marcha';
  if (r < 0.5) return 'Tu carrera, un cuarto adentro';
  if (r < 0.75) return 'Tu carrera, por la mitad';
  return 'Tu carrera, en la recta final';
}

/** La insignia de una materia en curso en Inicio: cómo vienen las notas cargadas, sin prometer un resultado. */
export interface EstadoEnCurso {
  etiqueta: string;
  icono: Icono;
  tono: Tono;
}

export function estadoEnCurso(c: Pick<MateriaEnCurso, 'cursada' | 'porCerrar'> & { id?: string }, regla?: ReglaCursada): EstadoEnCurso {
  if (c.porCerrar?.enEspera) return { etiqueta: 'Esperando el resultado', icono: 'info', tono: 'bloqueada' };
  if (c.porCerrar) return { etiqueta: 'Terminó', icono: 'info', tono: 'cursando' };
  const s = seguimientoCursada(c.cursada, regla, c.id);
  const evaluaciones = c.cursada.evaluaciones ?? [];
  const sinAprobar = exigencias(evaluaciones, 'regular').fallan.length;
  if (sinAprobar) return { etiqueta: `${sinAprobar} sin aprobar`, icono: 'alerta', tono: 'recursar' };
  // Un aprobado o desaprobado cargado no es «sin notas», aunque no haya número
  if (s.conNota === 0) return { etiqueta: evaluaciones.some(e => e.resultado !== undefined) ? 'Sin promedio' : 'Sin notas', icono: 'play', tono: 'cursando' };
  // Una opcional sola no dice cómo venís
  if (!efectivas(evaluaciones).some(x => !x.e.opcional && x.nota !== null)) return { etiqueta: 'Solo opcionales', icono: 'play', tono: 'cursando' };
  if (s.debajo.length) return { etiqueta: s.debajo.length === 1 ? '1 nota baja' : `${s.debajo.length} notas bajas`, icono: 'alerta', tono: 'recursar' };
  if (s.enPromocion === s.conNota && !exigencias(evaluaciones, 'promocion').fallan.length) return { etiqueta: s.conNota === 1 ? 'Nota de promoción' : 'Notas de promoción', icono: 'check', tono: 'aprobada' };
  return { etiqueta: s.conNota === 1 ? 'Nota de regular' : 'Notas de regular o más', icono: 'mitad', tono: 'regular' };
}

/** Una materia que estás cursando, con sus notas, y si ya hay que contar cómo te fue. */
export interface MateriaEnCurso {
  id: string;
  nombre: string;
  cursada: Cursada;
  /** «Promedio 7,5 (2 notas)», o null sin notas. */
  resumen: string | null;
  /** Terminó el período: se pregunta cómo te fue (o quedó en espera). */
  porCerrar: CursadaPorCerrar | null;
}

/** Un turno de finales próximo o en curso, con su inscripción. */
export interface TurnoProximo {
  periodo: PeriodoExamen;
  abierta: boolean;
  /** Último día para inscribirse, si está abierta. */
  cierre?: Fecha;
}

export interface ModeloInicio {
  proxima: ProximaAccion | null;
  enCurso: MateriaEnCurso[];
  turnos: TurnoProximo[];
  hoy: Fecha;
  ciclo: number;
  porCerrar: (CursadaPorCerrar & { nombre: string })[];
  inscripcionesFinal: { periodo: PeriodoExamen; cierre: Fecha }[];
  proximoPeriodo: PeriodoExamen | undefined;
  rendir: ItemLista[];
  pendientesMesa: ItemLista[];
  riesgos: AvisoRiesgo[];
  proximo: ProximoCuatrimestre | null;
  paraCursar: ItemLista[];
  regular: EstudianteRegular;
  cantidades: { aprobadas: number; total: number; cursando: number; regulares: number };
  /** El usuario todavía no cargó nada. */
  vacio: boolean;
  /** Cursadas vigentes cuyos horarios cargados se pisan. */
  superposiciones: Superposicion[];
  /** Parciales y entregas sin cargar de hoy en adelante. */
  proximas: EvaluacionFechada[];
  /** Los que ya pasaron y hay que pedir la nota (sin los callados ni los de cursadas terminadas). */
  preguntas: EvaluacionFechada[];
}

export function modeloInicio(resumen: Resumen, datos: DatosUsuario, plan: Plan, cal: ConsultaCalendario, hoy: Fecha, calladas?: Callada[]): ModeloInicio {
  const items = listarItems(resumen, plan);
  const obligatorias = items.filter(i => i.clase === 'materia');
  const nombre = (id: string) => items.find(i => i.id === id)?.nombre ?? id;
  const proximo = proximoCuatrimestre(cal, hoy);

  const riesgos: AvisoRiesgo[] = [];
  for (const i of items) {
    const e = i.resumen.estado;
    if (e.estado === 'regular' && e.aplazos >= 3) {
      riesgos.push({ id: i.id, nombre: i.nombre, texto: `${e.aplazos} de 4 aplazos: si te aplazan otra vez tenés que recursarla`, gravedad: 'urgente' });
    }
    const r = i.resumen.rendir;
    if (e.estado === 'regular' && r.excepcion && r.sinCorrelativasHasta) {
      const dias = diasEntre(hoy, r.sinCorrelativasHasta);
      if (dias <= 120) riesgos.push({ id: i.id, nombre: i.nombre, texto: `Sin correlativas para rendir solo hasta el ${fechaLista(r.sinCorrelativasHasta, hoy)} (${dias} días)`, gravedad: dias <= 45 ? 'urgente' : 'atencion' });
    }
  }

  const porCerrar = cursadasPorCerrar(datos, cal, hoy).map(c => ({ ...c, nombre: nombre(c.materiaId) }));
  const { proximas, pasadas } = evaluacionesAgenda(items, hoy);
  // Si la cursada ya terminó manda «¿Cómo te fue?»: no se pregunta por cada nota
  const terminadas = new Set(porCerrar.map(c => `${c.materiaId}/${c.cursadaId}`));
  const preguntas = sinCalladas(pasadas.filter(x => !terminadas.has(`${x.materiaId}/${x.cursadaId}`)), calladas, hoy);
  const abiertas = new Map(resumen.calendario.inscripcionesFinalAbiertas.map(p => [p.id, p.cierre]));
  const modelo: Omit<ModeloInicio, 'proxima'> = {
    hoy,
    ciclo: resumen.ciclo,
    // Primero las que hay que cerrar (sin las que quedaron en espera), después el resto
    enCurso: enCurso(items)
      .map(({ item, cursada }) => ({ id: item.id, nombre: item.nombre, cursada, resumen: resumenCorto(cursada, item.id), porCerrar: porCerrar.find(c => c.materiaId === item.id) ?? null }))
      .sort((a, b) => Number(!!b.porCerrar && !b.porCerrar.enEspera) - Number(!!a.porCerrar && !a.porCerrar.enEspera)),
    turnos: [...cal.cal.periodosExamen]
      .filter(p => p.hasta >= hoy)
      .sort((a, b) => a.desde.localeCompare(b.desde))
      .slice(0, 2)
      .map(periodo => ({ periodo, abierta: abiertas.has(periodo.id), ...(abiertas.has(periodo.id) ? { cierre: abiertas.get(periodo.id)! } : {}) })),
    porCerrar,
    inscripcionesFinal: resumen.calendario.inscripcionesFinalAbiertas.map(({ cierre, ...periodo }) => ({ periodo, cierre })),
    proximoPeriodo: resumen.calendario.proximoPeriodoExamen,
    rendir: items.filter(i => cumpleFiltro(i, 'rendir')),
    pendientesMesa: items.filter(i => i.resumen.estado.pendienteRegistrarMesa),
    riesgos: riesgos.sort((a, b) => (a.gravedad === b.gravedad ? 0 : a.gravedad === 'urgente' ? -1 : 1)),
    proximo,
    paraCursar: proximo
      ? obligatorias.filter(i => cumpleFiltro(i, 'habilitadas') && (i.resumen.inicia === proximo.cuatrimestre))
      : [],
    regular: resumen.estudianteRegular,
    cantidades: {
      aprobadas: obligatorias.filter(i => i.resumen.estado.estado === 'aprobada').length,
      total: obligatorias.length,
      cursando: obligatorias.filter(i => i.resumen.estado.estado === 'cursando').length,
      regulares: obligatorias.filter(i => i.resumen.estado.estado === 'regular').length,
    },
    vacio: datos.materias.length === 0,
    superposiciones: superposicionesVigentes(datos, nombre, resumen.ciclo),
    proximas,
    preguntas,
  };
  return { ...modelo, proxima: proximaAccion(modelo) };
}

export { aItem };
