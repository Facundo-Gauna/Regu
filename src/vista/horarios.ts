// Horarios de cursada y superposición. La persona carga a mano los días y horas de cada cursada; acá se valida cada franja
// y se calcula si dos cursadas vigentes del mismo período se pisan. Puro: no toca los datos.

import type { Cursada, DatosUsuario, DiaSemana, FranjaHoraria, Id } from '../motor/tipos.ts';

export const DIAS: { valor: DiaSemana; corto: string; nombre: string }[] = [
  { valor: 'lun', corto: 'Lun', nombre: 'lunes' },
  { valor: 'mar', corto: 'Mar', nombre: 'martes' },
  { valor: 'mie', corto: 'Mié', nombre: 'miércoles' },
  { valor: 'jue', corto: 'Jue', nombre: 'jueves' },
  { valor: 'vie', corto: 'Vie', nombre: 'viernes' },
  { valor: 'sab', corto: 'Sáb', nombre: 'sábado' },
];

const ORDEN_DIA = new Map(DIAS.map((d, i) => [d.valor, i]));
const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const nombreDia = (d: DiaSemana): string => DIAS.find(x => x.valor === d)?.nombre ?? d;

/** Minutos desde las 00:00, o null si no es una hora HH:MM válida. */
export function minutos(hora: string): number | null {
  const m = HORA.exec(hora);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** null si la franja está bien; si no, el motivo en una frase. Lo usan el formulario y la lectura del backup. */
export function validarFranja(f: unknown): string | null {
  const o = (typeof f === 'object' && f !== null ? f : {}) as Record<string, unknown>;
  if (typeof o['dia'] !== 'string' || !ORDEN_DIA.has(o['dia'] as DiaSemana)) return 'Elegí un día de lunes a sábado';
  const inicio = typeof o['inicio'] === 'string' ? minutos(o['inicio']) : null;
  const fin = typeof o['fin'] === 'string' ? minutos(o['fin']) : null;
  if (inicio === null || fin === null) return 'Escribí la hora como 18:30';
  if (fin <= inicio) return 'La hora de fin tiene que ser después de la de inicio';
  return null;
}

/** Ordena por día y hora de inicio, para mostrar y guardar siempre igual. */
export function ordenarFranjas(franjas: readonly FranjaHoraria[]): FranjaHoraria[] {
  return [...franjas].sort((a, b) => ORDEN_DIA.get(a.dia)! - ORDEN_DIA.get(b.dia)! || a.inicio.localeCompare(b.inicio) || a.fin.localeCompare(b.fin));
}

/** «Lun 18:00–20:00». */
export const textoFranja = (f: FranjaHoraria): string => `${DIAS.find(d => d.valor === f.dia)?.corto ?? f.dia} ${f.inicio}–${f.fin}`;

type Periodo = Pick<Cursada, 'ciclo' | 'cuatrimestre'>;

/** Mismo ciclo y mismo cuatrimestre; una anual ocupa los dos cuatrimestres de su ciclo. */
export function periodosSeSuperponen(a: Periodo, b: Periodo): boolean {
  if (a.ciclo !== b.ciclo) return false;
  return a.cuatrimestre === b.cuatrimestre || a.cuatrimestre === 'anual' || b.cuatrimestre === 'anual';
}

/** El rato que comparten dos franjas, o null. Franjas contiguas (una termina cuando empieza la otra) no se pisan. */
function interseccion(a: FranjaHoraria, b: FranjaHoraria): { inicio: string; fin: string } | null {
  if (a.dia !== b.dia) return null;
  const inicio = a.inicio > b.inicio ? a.inicio : b.inicio;
  const fin = a.fin < b.fin ? a.fin : b.fin;
  return inicio < fin ? { inicio, fin } : null;
}

export function franjasSeSuperponen(a: FranjaHoraria, b: FranjaHoraria): boolean {
  return interseccion(a, b) !== null;
}

export interface CursadaConNombre {
  materiaId: Id;
  nombre: string;
  cursada: Cursada;
}

export interface Superposicion {
  a: { materiaId: Id; nombre: string };
  b: { materiaId: Id; nombre: string };
  dia: DiaSemana;
  /** El rato en común. */
  inicio: string;
  fin: string;
}

/** Cada par de franjas de materias distintas, del mismo período, que se pisan. En el orden en que vienen las cursadas. */
export function superposiciones(cursadas: readonly CursadaConNombre[]): Superposicion[] {
  const res: Superposicion[] = [];
  for (let i = 0; i < cursadas.length; i++) {
    for (let j = i + 1; j < cursadas.length; j++) {
      const x = cursadas[i]!;
      const y = cursadas[j]!;
      if (x.materiaId === y.materiaId || !periodosSeSuperponen(x.cursada, y.cursada)) continue;
      for (const fa of ordenarFranjas(x.cursada.horarios ?? [])) {
        for (const fb of ordenarFranjas(y.cursada.horarios ?? [])) {
          const r = interseccion(fa, fb);
          if (r) res.push({ a: { materiaId: x.materiaId, nombre: x.nombre }, b: { materiaId: y.materiaId, nombre: y.nombre }, dia: fa.dia, ...r });
        }
      }
    }
  }
  return res;
}

/**
 * Las superposiciones entre lo que estás cursando ahora o tenés anotado para después: cursadas «cursando» del ciclo
 * dado o siguientes, sin las que ya terminaron y esperan el resultado.
 */
export function superposicionesVigentes(datos: DatosUsuario, nombre: (id: Id) => string, ciclo: number): Superposicion[] {
  const vigentes = datos.materias.flatMap(m =>
    m.cursadas
      .filter(c => c.resultado === 'cursando' && !c.enEspera && c.ciclo >= ciclo && c.horarios?.length)
      .map(cursada => ({ materiaId: m.materiaId, nombre: nombre(m.materiaId), cursada })),
  );
  return superposiciones(vigentes);
}

/** «Física II y Diseño se pisan el martes de 19:00 a 20:00.» */
export function textoSuperposicion(s: Superposicion): string {
  return `${s.a.nombre} y ${s.b.nombre} se pisan el ${nombreDia(s.dia)} de ${s.inicio} a ${s.fin}.`;
}
