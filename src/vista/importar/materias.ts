// Qué materia del plan es la de la página: el campus y autogestión no usan siempre el mismo nombre que el plan.

import { normalizar } from '../materias.ts';

const CARRERAS = ['sistemas', 'isi', 'electronica', 'electrica', 'mecanica', 'quimica', 'civil', 'industrial', 'basicas', 'programacion'];

/** Saca del nombre del curso lo que no es la materia: el año, la carrera («- Sistemas») y la comisión. */
export function limpiarNombreCurso(nombre: string): string {
  let s = nombre.replace(/\s+/g, ' ').trim();
  // Los espacios ya son de a uno
  s = s.replace(/[-–(]? ?\b(comisi[oó]n|com\.?) ?\d+\)?/gi, ' ');
  s = s.replace(/\b(19|20)\d{2}\b/g, ' ');
  // Un sufijo «- Carrera» al final
  const guion = Math.max(s.lastIndexOf('-'), s.lastIndexOf('–'));
  const resto = s.slice(guion + 1).trimStart();
  if (guion > 0 && /\s/.test(s[guion - 1]!) && resto && CARRERAS.includes(normalizar(resto).replace(/[^a-z]/g, ''))) s = s.slice(0, guion - 1);
  return sinGuionesNiEspaciosEnLosBordes(s.replace(/\s+/g, ' '));
}

/** Saca espacios y guiones de las puntas, recorriendo el texto una vez. */
function sinGuionesNiEspaciosEnLosBordes(s: string): string {
  const borde = (c: string | undefined) => c === ' ' || c === '-' || c === '–';
  let ini = 0;
  let fin = s.length;
  while (ini < fin && borde(s[ini])) ini++;
  while (fin > ini && borde(s[fin - 1])) fin--;
  return s.slice(ini, fin);
}

const palabras = (s: string) => normalizar(s).replace(/[^a-z0-9]+/g, ' ').trim();
/** Tolera singular y plural (Estructura/Estructuras, Negocio/Negocios). Los números romanos no cambian. */
const sinPlural = (s: string) => palabras(s).split(' ').map(p => (p.length > 3 && p.endsWith('s') ? p.slice(0, -1) : p)).join(' ');

export interface Emparejamiento {
  id: string | null;
  /** false: no es el mismo nombre (o no se encontró): hay que mostrarlo para que la persona lo revise. */
  exacto: boolean;
}

export function emparejarMateria(nombre: string, opciones: { id: string; nombre: string }[]): Emparejamiento {
  const limpio = limpiarNombreCurso(nombre);
  const exacta = opciones.filter(o => palabras(o.nombre) === palabras(limpio));
  if (exacta.length === 1) return { id: exacta[0]!.id, exacto: true };
  const parecida = opciones.filter(o => sinPlural(o.nombre) === sinPlural(limpio));
  if (parecida.length === 1) return { id: parecida[0]!.id, exacto: false };
  return { id: null, exacto: false };
}
