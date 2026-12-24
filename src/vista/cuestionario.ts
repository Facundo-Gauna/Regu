// «¿Nos das una mano?»: preguntas cortas sobre lo que el plan de cada carrera no aclara. Puro (se prueba en Node).
// Salen de los datos que faltan (régimen, horas, electivas) y de una lista curada de celdas dudosas. El texto crudo de
// `verificar` nunca se muestra, y no se pregunta por horarios.

import type { Plan } from '../motor/tipos.ts';
import { CONTEXTO_MAX, DATOS_MAX_RESPUESTAS, type EnvioDatos, type RespuestaDato } from './feedback.ts';

export type TipoPregunta = 'cuatrimestre' | 'correlativas' | 'rendir' | 'horas' | 'oferta';
export interface Opcion { texto: string; pideDetalle?: boolean }
export interface Pregunta {
  /** Estable por plan: plan/sujeto/tipo. Con él se recuerda que ya se contestó y se agrupan las respuestas. */
  id: string;
  /** Materia, electiva, requisito o paquete del plan. */
  sujetoId: string;
  tipo: TipoPregunta;
  texto: string;
  opciones: Opcion[];
}
export interface RespuestaElegida { opcion?: string | undefined; detalle?: string | undefined }
export type Situacion = 'cursada' | 'cursando' | undefined;

export const NO_SE = 'No sé';

interface Duda {
  plan: string;
  sujeto: string;
  tipo: 'correlativas' | 'rendir';
  /** El plan pide «todas» y no dice si incluye las electivas. */
  porElectivas?: boolean;
}
const dudas = (plan: string, tipo: Duda['tipo'], ...sujetos: string[]): Duda[] => sujetos.map(sujeto => ({ plan: `utn-frvm-${plan}`, sujeto, tipo }));

const rendirConElectivas = (plan: string): Duda[] => dudas(plan, 'rendir', 'proyecto-final').map(d => ({ ...d, porElectivas: true }));

/** Celdas de correlativas que quedaron en duda al transcribir cada plan (un test comprueba que existan). */
export const DUDAS: readonly Duda[] = [
  ...dudas('civil-2023', 'rendir', 'proyecto-final'),
  ...dudas('civil-2023', 'correlativas', 'practica-profesional-supervisada'),
  ...dudas('electronica-2023', 'correlativas', 'ingenieria-sociedad', 'practica-profesional-supervisada'),
  ...rendirConElectivas('electronica-2023'),
  ...dudas('industrial-2023', 'correlativas', 'algebra-general-y-geometria-analitica', 'practica-profesional-supervisada'),
  ...dudas('industrial-2023', 'rendir', 'proyecto-final'),
  ...dudas('isi-2008', 'correlativas', 'programacion-avanzada', 'habilitacion-profesional'),
  ...dudas('isi-2023', 'correlativas', 'comunicacion-datos', 'testing-software', 'reingenieria-procesos-negocio', 'programacion-avanzada',
    'sistemas-soporte-decisiones', 'enfoque-lean-agil', 'seguridad-informatica', 'calidad-desarrollo-software', 'tecnologias-dlt-blockchain',
    'bases-datos-avanzadas', 'desarrollo-aplicaciones-web', 'habilitacion-profesional'),
  ...dudas('mecanica-2023', 'rendir', 'ingles-ii'),
  ...rendirConElectivas('mecanica-2023'),
  ...dudas('quimica-2023', 'correlativas', 'quimica-aplicada', 'practica-profesional-supervisada'),
  ...rendirConElectivas('quimica-2023'),
];

/** Siempre la misma variante para la misma pregunta. */
function variante(id: string, textos: string[]): string {
  let suma = 0;
  for (const c of id) suma = (suma + c.codePointAt(0)!) % 9973;
  return textos[suma % textos.length]!;
}

const anio = (nivel: number) => `${nivel}.${nivel === 1 || nivel === 3 ? 'er' : 'º'} año`;

const CUATRIMESTRES: Opcion[] = [{ texto: '1.er cuatrimestre' }, { texto: '2.º cuatrimestre' }, { texto: 'Es anual' }];
const ESCRIBO = 'Sí, lo escribo abajo';

interface Candidata extends Pregunta { nivel: number; deLaCarrera: boolean }

function crear(plan: Plan, sujeto: { id: string; nivel?: number }, tipo: TipoPregunta, textos: string[], opciones: Opcion[], deLaCarrera = false): Candidata {
  const id = `${plan.id}/${sujeto.id}/${tipo}`;
  return { id, sujetoId: sujeto.id, tipo, texto: variante(id, textos), opciones, nivel: sujeto.nivel ?? 99, deLaCarrera };
}

function deCuatrimestre(plan: Plan): Candidata[] {
  return [...plan.materias, ...plan.electivas]
    .filter(m => m.regimen === null || m.regimenOrigen === 'inferido')
    .map(m => crear(plan, m, 'cuatrimestre', [
      `¿Te acordás en qué cuatrimestre se cursa ${m.nombre}?`,
      `¿En qué cuatrimestre se cursa ${m.nombre}?`,
      `${m.nombre}: ¿sabés en qué cuatrimestre se cursa?`,
    ], CUATRIMESTRES));
}

function dePaquetes(plan: Plan): Candidata[] {
  return plan.paquetesElectivas.flatMap(p => {
    const r: Candidata[] = [];
    const cuando = anio(p.nivel);
    if (p.horasExigidas === null) {
      r.push(crear(plan, p, 'horas', [
        `¿Sabés cuántas horas de electivas se piden en ${cuando}?`,
        `¿Te suena cuántas horas de electivas hay que juntar en ${cuando}?`,
      ], [{ texto: ESCRIBO, pideDetalle: true }], true));
    }
    if (!plan.electivas.some(e => e.paquetesSugeridos.includes(p.id))) {
      r.push(crear(plan, p, 'oferta', [
        `¿Te acordás qué electivas se ofrecen en ${cuando}?`,
        `¿Conocés alguna electiva de ${cuando}? Contanos cuál.`,
      ], [{ texto: ESCRIBO, pideDetalle: true }], true));
    }
    return r;
  });
}

function dePps(plan: Plan): Candidata[] {
  return plan.requisitos
    .filter(r => r.tipo === 'pps' && (r.horas === null || r.horas === undefined))
    .map(r => crear(plan, r, 'horas', [
      '¿Sabés cuántas horas pide la Práctica Profesional Supervisada (PPS)?',
      '¿Te suena cuántas horas hay que cumplir en la PPS?',
    ], [{ texto: ESCRIBO, pideDetalle: true }], true));
}

function textosDeCorrelativas(nombre: string, esRequisito: boolean): string[] {
  if (esRequisito) return [`¿Sabés qué materias te piden para empezar la ${nombre}?`, `Para empezar la ${nombre}, ¿te acordás si piden alguna materia?`];
  return [`¿Te acordás qué te piden para cursar ${nombre}?`, `Para cursar ${nombre}, ¿sabés si te piden alguna materia antes?`];
}

function deDuda(plan: Plan, d: Duda): Candidata[] {
  const requisito = plan.requisitos.find(r => r.id === d.sujeto);
  const sujeto = requisito ?? [...plan.materias, ...plan.electivas].find(x => x.id === d.sujeto);
  if (!sujeto) return [];
  const deLaCarrera = !!requisito;
  const nivel = 'nivel' in sujeto ? sujeto.nivel : undefined;
  const item = { id: sujeto.id, ...(nivel === undefined ? {} : { nivel }) };
  if (d.tipo === 'correlativas') {
    return [crear(plan, item, 'correlativas', textosDeCorrelativas(sujeto.nombre, !!requisito), [
      { texto: 'No piden ninguna' }, { texto: 'Piden alguna (la escribo)', pideDetalle: true },
    ], deLaCarrera)];
  }
  if (d.porElectivas) {
    return [crear(plan, item, 'rendir', [
      `Para rendir ${sujeto.nombre}, ¿también piden tener aprobadas las electivas?`,
      `¿Sabés si para rendir ${sujeto.nombre} hay que tener las electivas aprobadas?`,
    ], [{ texto: 'Sí, también las electivas' }, { texto: 'No, las electivas no' }], deLaCarrera)];
  }
  return [crear(plan, item, 'rendir', [
    `¿Te acordás qué hay que tener aprobado para rendir ${sujeto.nombre}?`,
    `Para rendir ${sujeto.nombre}, ¿sabés qué materias tenés que tener aprobadas?`,
  ], [{ texto: 'Ninguna materia' }, { texto: 'Algunas (las escribo)', pideDetalle: true }, { texto: 'Todas las del plan' }], deLaCarrera)];
}

/** El año más alto en el que cursó o cursa algo (0 si no cargó nada). */
function nivelAlcanzado(plan: Plan, situacion: (id: string) => Situacion): number {
  return Math.max(0, ...plan.materias.filter(m => situacion(m.id)).map(m => m.nivel));
}

/** Lo ya cursado, lo que se está cursando, lo de toda la carrera (si ya llegó a ese año) y al final el resto. */
function prioridad(c: Candidata, situacion: (id: string) => Situacion, alcanzado: number): number {
  const s = situacion(c.sujetoId);
  if (s === 'cursada') return 0;
  if (s === 'cursando') return 1;
  return c.deLaCarrera && Math.min(c.nivel, 5) <= alcanzado ? 2 : 3;
}

export function situacionDe(estado: string | undefined): Situacion {
  if (estado === 'aprobada' || estado === 'regular') return 'cursada';
  return estado === 'cursando' ? 'cursando' : undefined;
}

/** Las preguntas sin contestar de ese plan, en el orden en que conviene hacerlas. */
export function preguntasPendientes(plan: Plan, situacion: (id: string) => Situacion, respondidas: ReadonlySet<string>): Pregunta[] {
  const alcanzado = nivelAlcanzado(plan, situacion);
  const todas = [
    ...deCuatrimestre(plan),
    ...DUDAS.filter(d => d.plan === plan.id).flatMap(d => deDuda(plan, d)),
    ...dePaquetes(plan),
    ...dePps(plan),
  ];
  return todas
    .filter(c => !respondidas.has(c.id))
    .sort((a, b) => prioridad(a, situacion, alcanzado) - prioridad(b, situacion, alcanzado) || a.nivel - b.nivel)
    .map(({ nivel: _n, deLaCarrera: _c, ...pregunta }) => pregunta);
}

/** Hasta 3, en orden, con no más de 2 del mismo tipo si hay de otro. */
export function siguienteRonda(pendientes: Pregunta[]): Pregunta[] {
  const ronda: Pregunta[] = [];
  for (const p of pendientes) {
    if (ronda.length < DATOS_MAX_RESPUESTAS && ronda.filter(q => q.tipo === p.tipo).length < 2) ronda.push(p);
  }
  const resto = pendientes.filter(p => !ronda.includes(p));
  return [...ronda, ...resto.slice(0, DATOS_MAX_RESPUESTAS - ronda.length)];
}

/** ¿La opción elegida necesita que se escriba algo? Solo entonces se muestra el campo y viaja el texto. */
export const pideTexto = (p: Pregunta, opcion?: string): boolean => p.opciones.some(o => o.texto === opcion && o.pideDetalle);

/** «Ingeniería en Sistemas de Información» → «Sistemas de Información». */
export const nombreCorto = (carrera: string): string => carrera.replace(/^Ingeniería (?:en )?/, '');

export interface Armado {
  /** null si no hay nada para mandar. */
  envio: EnvioDatos | null;
  /** Ids que no se vuelven a preguntar (incluye los «No sé»). */
  contestadas: string[];
  /** Pregunta a la que le falta el texto que pide la opción elegida. */
  falta?: string;
}

export function armarEnvioDatos(plan: Plan, ronda: Pregunta[], elegidas: Record<string, RespuestaElegida>, trampa = ''): Armado {
  const contestadas: string[] = [];
  const respuestas: RespuestaDato[] = [];
  let falta: string | undefined;
  for (const p of ronda) {
    const { opcion, detalle } = elegidas[p.id] ?? {};
    if (opcion === NO_SE) {
      contestadas.push(p.id);
      continue;
    }
    if (!opcion) continue;
    const escribe = pideTexto(p, opcion);
    const texto = escribe ? detalle?.trim().slice(0, CONTEXTO_MAX) : undefined;
    if (escribe && !texto) falta ??= p.id;
    contestadas.push(p.id);
    respuestas.push({ id: p.id, pregunta: p.texto.slice(0, CONTEXTO_MAX), respuesta: opcion, ...(texto ? { detalle: texto } : {}) });
  }
  const envio: EnvioDatos | null = respuestas.length
    ? { tipo: 'dato', carrera: plan.carrera.nombre, plan: String(plan.anioPlan), respuestas, sitio_web: trampa }
    : null;
  return { envio, contestadas, ...(falta ? { falta } : {}) };
}

export function textoDeDatos(e: EnvioDatos): string {
  const lineas = e.respuestas.flatMap(r => [r.pregunta, `→ ${r.respuesta}${r.detalle ? `: ${r.detalle}` : ''}`, '']);
  return ['Regu · Datos de una carrera', `${e.carrera} · plan ${e.plan}`, '', ...lineas].join('\n').trimEnd();
}
