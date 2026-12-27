// Rutas de la app, con hash (#/materias): funcionan en cualquier hosting estático y sin configurar el servidor.

import { DATOS_AVISO, type AvisoRef, type DatoAviso } from './feedback.ts';
import { FILTROS, type Filtro } from './materias.ts';

export type Ruta =
  | { nombre: 'inicio' }
  | { nombre: 'materias'; filtro: Filtro }
  | { nombre: 'materia'; id: string }
  | { nombre: 'plan'; seleccion?: string }
  | { nombre: 'finales' }
  | { nombre: 'calendario' }
  | { nombre: 'progreso' }
  | { nombre: 'planificar' }
  | { nombre: 'ajustes' }
  /** Lo que llega en un enlace compartido. */
  | { nombre: 'usar'; s: string }
  | { nombre: 'cargar'; materiaId?: string; parte?: string; evaluacionId?: string }
  | { nombre: 'contanos'; preguntas?: true; desde?: 'regla'; titulo?: string; materiaId?: string; dato?: DatoAviso }
  | { nombre: 'mas'; tramites?: true };

const FILTROS_VALIDOS = new Set<string>(FILTROS.map(f => f.clave));

/** "#/materias?f=habilitadas" → { nombre: 'materias', filtro: 'habilitadas' }. Cualquier cosa desconocida cae en Inicio. */
export function parseRuta(hash: string): Ruta {
  const sinHash = hash.replace(/^#/, '');
  const [ruta = '', consulta = ''] = sinHash.split('?');
  const partes = ruta.split('/').filter(Boolean);
  const params = new URLSearchParams(consulta);
  switch (partes[0]) {
    case 'materias': {
      const f = params.get('f') ?? '';
      return { nombre: 'materias', filtro: FILTROS_VALIDOS.has(f) ? (f as Filtro) : 'todas' };
    }
    case 'materia':
      return partes[1] ? { nombre: 'materia', id: decodeURIComponent(partes[1]) } : { nombre: 'materias', filtro: 'todas' };
    case 'plan': {
      const sel = params.get('sel');
      return sel ? { nombre: 'plan', seleccion: sel } : { nombre: 'plan' };
    }
    case 'finales': return { nombre: 'finales' };
    case 'cargar': {
      const m = params.get('m');
      const p = params.get('p');
      const e = params.get('e');
      return { nombre: 'cargar', ...(m ? { materiaId: m } : {}), ...(m && p ? { parte: p } : {}), ...(m && e ? { evaluacionId: e } : {}) };
    }
    case 'calendario': return { nombre: 'calendario' };
    case 'progreso': return { nombre: 'progreso' };
    case 'planificar': return { nombre: 'planificar' };
    case 'ajustes': return { nombre: 'ajustes' };
    case 'usar': return { nombre: 'usar', s: params.get('s') ?? '' };
    case 'contanos': {
      if (partes[1] === 'preguntas') return { nombre: 'contanos', preguntas: true };
      const t = params.get('t');
      const m = params.get('m');
      if (params.get('d') !== 'regla' || !t) return { nombre: 'contanos' };
      const dato = DATOS_AVISO.find(d => d === params.get('k'));
      return { nombre: 'contanos', desde: 'regla', titulo: t, ...(m ? { materiaId: m } : {}), ...(dato ? { dato } : {}) };
    }
    case 'mas': return partes[1] === 'tramites' ? { nombre: 'mas', tramites: true } : { nombre: 'mas' };
    default: return { nombre: 'inicio' };
  }
}

const parametro = (nombre: string, valor: string | undefined) => (valor ? `&${nombre}=${encodeURIComponent(valor)}` : '');

export const enlaces = {
  inicio: () => '#/',
  materias: (filtro?: Filtro) => (filtro && filtro !== 'todas' ? `#/materias?f=${filtro}` : '#/materias'),
  materia: (id: string) => `#/materia/${encodeURIComponent(id)}`,
  plan: (seleccion?: string) => (seleccion ? `#/plan?sel=${encodeURIComponent(seleccion)}` : '#/plan'),
  finales: () => '#/finales',
  calendario: () => '#/calendario',
  progreso: () => '#/progreso',
  planificar: () => '#/planificar',
  ajustes: () => '#/ajustes',
  /** `s`: lo compartido, en base64url (no necesita codificarse). */
  usar: (s: string) => `#/usar?s=${s}`,
  mas: () => '#/mas',
  /** La guía corta de trámites. */
  tramites: () => '#/mas/tramites',
  contanos: (ctx?: Omit<AvisoRef, 'materiaId' | 'dato'> & { materiaId?: string | undefined; dato?: DatoAviso | undefined }) =>
    ctx ? `#/contanos?d=regla&t=${encodeURIComponent(ctx.titulo)}${parametro('m', ctx.materiaId)}${parametro('k', ctx.dato)}` : '#/contanos',
  /** El cuestionario «¿Nos das una mano?». */
  preguntas: () => '#/contanos/preguntas',
  /** `evaluacion`: abre la carga de esa. */
  cargar: (materiaId?: string, parte?: string, evaluacion?: string) =>
    materiaId ? `#/cargar?m=${encodeURIComponent(materiaId)}${parametro('p', parte)}${parametro('e', evaluacion)}` : '#/cargar',
};

/** A qué pestaña de la navegación pertenece cada ruta. */
export function pestaña(r: Ruta): 'inicio' | 'materias' | 'plan' | 'finales' | 'mas' {
  switch (r.nombre) {
    case 'inicio': return 'inicio';
    case 'materias':
    case 'materia':
    case 'usar': return 'materias';
    case 'plan': return 'plan';
    case 'finales': return 'finales';
    case 'cargar': return 'inicio';
    default: return 'mas';
  }
}
