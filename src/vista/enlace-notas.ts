// El enlace para compartir cómo se califica una cursada. Formato propio, compacto y con versión (no es el guardado):
//
//   [1, nombre, materia, partes, evaluaciones, mínimo por parte, cómo se aprueba]
//   partes:       [nombre, peso, mejores, cátedra]   (cátedra: n = parte n de la regla, desde 1; -1 = puntos; 0 = propia)
//   evaluaciones: [nombre, tipo, parte, porcentaje, marcas, mínimo]   (marcas: 1 conceptual, 2 opcional, 4 frena)
//   mínimo:       0 sin decir, -1 no se pide, o la nota
//   aprobar:      0, o [promo en cada, promo promedio, regular en cada, regular promedio, instancias, de la cátedra]
//
// Los valores por defecto del final de cada lista se omiten. Va en base64url de UTF-8.
//
// Nunca lleva notas, resultados, fechas, ids, horarios ni datos del perfil: se arma eligiendo campo por campo. Al leer no
// se confía en nada, y algo que no se entiende se rechaza entero.

import type { CriterioAprobacion, Cursada, Evaluacion, Id, ReglaCursada, SistemaNotas, TipoEvaluacion } from '../motor/tipos.ts';
import { aplicarPartida, armar, borradorDe, leerCriterio, type Modo, type Partida } from './editor-notas.ts';
import { estructuraDeCatedra } from './estructura.ts';
import { errorDeEvaluacion, PARTE_PUNTOS } from './opciones.ts';
import type { FormaNotas } from './sistemas.ts';

export const ENLACE_INVALIDO = 'Este enlace está incompleto o no es de Regu';
export const ENLACE_NUEVO = 'Actualizá Regu: este enlace es de una versión más nueva';

const VERSION = 1;
/** Alcanza para 60 evaluaciones y 12 partes con nombres de 80 letras de cualquier alfabeto. */
const LARGO_MAXIMO = 40_000;
const MAX_EVALUACIONES = 60;
const MAX_PARTES = 12;
const MAX_NOMBRE = 80;
const TIPOS: TipoEvaluacion[] = ['parcial', 'tp', 'otra'];

export interface ParteCompartida {
  nombre: string;
  peso: number;
  mejores?: number;
  /** Es una parte de la regla de la cátedra: su posición en la regla, o la de puntos. */
  catedra?: number | 'puntos';
}

/** Lo que trae un enlace, ya validado. */
export interface Compartido {
  nombre: string;
  materiaId: Id;
  partes: ParteCompartida[];
  evaluaciones: FormaNotas['evaluaciones'];
  minimoParte?: number;
  sinMinimo?: true;
  criterio?: CriterioAprobacion | undefined;
  /** El criterio es el de la regla de la cátedra, no uno que fijó la persona. */
  deCatedra?: true;
}

export type Leido = { ok: true; compartido: Compartido } | { ok: false; error: string };
export type Enlace = { ok: true; s: string; compartido: Compartido } | { ok: false; error: string };

// ---------- Armar ----------

/** Saca los valores por defecto del final. */
function recortar(valores: unknown[], porDefecto: unknown[], minimo: number): unknown[] {
  let n = valores.length;
  while (n > minimo && valores[n - 1] === porDefecto[n - 1]) n--;
  return valores.slice(0, n);
}

/** Las partes de la regla de la cátedra, si la cursada usa justo esas. */
function catedraDe(ids: Id[], regla: ReglaCursada | undefined): (number | undefined)[] {
  if (ids.length === 1 && ids[0] === PARTE_PUNTOS) return [-1];
  const de = regla && estructuraDeCatedra(regla);
  const suyas = de?.estructura.partes.map(p => p.id) ?? [];
  const coincide = ids.length === suyas.length && suyas.every(id => ids.includes(id));
  return ids.map(id => (coincide ? suyas.indexOf(id) + 1 : undefined));
}

/** Cómo se aprueba: lo que fijó la persona o, con partes, las notas de referencia con las que calcula. */
function aprobarDe(c: Cursada, deCatedra: boolean): unknown {
  const referencias = c.umbrales ?? c.estructura?.referencias;
  const criterio: CriterioAprobacion | undefined = c.criterio
    ?? (c.estructura && referencias ? { promocion: { promedioMin: referencias.promocion }, regular: { promedioMin: referencias.regular } } : undefined);
  if (!criterio) return 0;
  const { promocion: p, regular: r, instancias } = criterio;
  return recortar([p.cadaInstanciaMin ?? 0, p.promedioMin ?? 0, r.cadaInstanciaMin ?? 0, r.promedioMin ?? 0, c.estructura ? 0 : (instancias ?? 0), !c.criterio && !c.umbrales && deCatedra ? 1 : 0], [0, 0, 0, 0, 0, 0], 4);
}

/** Las que forman parte de la regla: sin recuperatorios y, con partes, sin las que quedaron fuera. */
function queViajan(c: Cursada): Evaluacion[] {
  const partes = c.estructura?.partes ?? [];
  return (c.evaluaciones ?? []).filter(e => e.tipo !== 'recuperatorio' && !e.reemplazaA && (!partes.length || partes.some(p => p.id === e.parte)));
}

function problemaDeTamaño(partes: { nombre: string }[], evaluaciones: Evaluacion[]): string | null {
  if (!evaluaciones.length && !partes.length) return 'Todavía no hay evaluaciones para compartir';
  if (partes.length > MAX_PARTES) return `Se pueden compartir hasta ${MAX_PARTES} partes`;
  if (evaluaciones.length > MAX_EVALUACIONES) return `Se pueden compartir hasta ${MAX_EVALUACIONES} evaluaciones`;
  const largo = [...partes, ...evaluaciones].find(x => x.nombre.trim().length > MAX_NOMBRE);
  return largo ? `«${largo.nombre.trim().slice(0, 30)}…» tiene más de ${MAX_NOMBRE} letras: acortalo para compartirlo` : null;
}

function base64url(texto: string): string {
  let binario = '';
  for (const b of new TextEncoder().encode(texto)) binario += String.fromCharCode(b);
  return btoa(binario).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/** El enlace de una cursada, o por qué no se puede armar. Lo que sale de acá siempre se puede leer. */
export function armarEnlace(c: Cursada, nombre: string, materiaId: Id, regla?: ReglaCursada): Enlace {
  const partes = c.estructura?.partes ?? [];
  const evaluaciones = queViajan(c);
  const problema = problemaDeTamaño(partes, evaluaciones);
  if (problema) return { ok: false, error: problema };
  const catedra = catedraDe(partes.map(p => p.id), regla);
  const marcas = (e: Evaluacion) => (e.conceptual ? 1 : 0) | (e.opcional ? 2 : 0) | (e.frena ? 4 : 0);
  const s = base64url(JSON.stringify([
    VERSION,
    nombre.trim().slice(0, MAX_NOMBRE).trim(),
    materiaId,
    partes.map((p, i) => recortar([p.nombre.trim(), p.peso, p.mejores ?? 0, catedra[i] ?? 0], ['', 0, 0, 0], 2)),
    evaluaciones.map(e => recortar([e.nombre.trim(), Math.max(0, TIPOS.indexOf(e.tipo)), partes.findIndex(p => p.id === e.parte), e.peso ?? 0, marcas(e), e.minimo ?? 0], ['', 0, -1, 0, 0, 0], 1)),
    c.estructura?.sinMinimo ? -1 : (c.estructura?.minimoParte ?? 0),
    aprobarDe(c, catedra.some(x => x !== undefined)),
  ]));
  const leido = leerEnlace(s);
  if (leido.ok) return { ok: true, s, compartido: leido.compartido };
  // Se dice lo mismo que diría el editor
  const editor = armar(borradorDe(c), c, regla, () => 'x', materiaId);
  return { ok: false, error: editor.ok ? 'Así como están no se pueden compartir: revisalas en «Personalizar mis notas»' : editor.error };
}

// ---------- Leer ----------

class Invalido extends Error {}

function exigir(condicion: unknown): asserts condicion {
  if (!condicion) throw new Invalido();
}

function lista(x: unknown, minimo: number, maximo: number): unknown[] {
  exigir(Array.isArray(x) && x.length >= minimo && x.length <= maximo);
  return x;
}

function numero(x: unknown, porDefecto?: number): number {
  const n = x === undefined ? porDefecto : x;
  exigir(typeof n === 'number' && Number.isFinite(n));
  return n;
}

const entero = (x: unknown, desde: number, hasta: number, porDefecto?: number): number => {
  const n = numero(x, porDefecto);
  exigir(Number.isInteger(n) && n >= desde && n <= hasta);
  return n;
};

/** Sin caracteres de control, ni los que dan vuelta el texto, ni medio carácter. */
const RAROS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]|\p{Surrogate}/u;

function texto(x: unknown): string {
  exigir(typeof x === 'string' && x.length <= MAX_NOMBRE && !RAROS.test(x) && x.trim());
  return x.trim();
}

function leerParte(x: unknown): ParteCompartida {
  const [nombre, peso, mejores, catedra] = lista(x, 2, 4);
  const p = numero(peso);
  exigir(p > 0 && p <= 1_000_000);
  const m = entero(mejores, 0, 60, 0);
  const r = entero(catedra, -1, MAX_PARTES, 0);
  return { nombre: texto(nombre), peso: p, ...(m ? { mejores: m } : {}), ...(r ? { catedra: r < 0 ? 'puntos' as const : r - 1 } : {}) };
}

function leerEvaluacion(x: unknown, partes: number): FormaNotas['evaluaciones'][number] {
  const [nombre, tipo, parte, peso, marcas, minimo] = lista(x, 1, 6);
  const i = entero(parte, -1, partes - 1, -1);
  // Con partes, todas van en una; sin partes no hay porcentajes
  exigir(partes ? i >= 0 : i === -1);
  const porcentaje = numero(peso, 0);
  exigir(porcentaje >= 0 && porcentaje <= 100 && (partes || !porcentaje));
  const m = entero(marcas, 0, 7, 0);
  const min = numero(minimo, 0);
  const reglas = {
    ...(m & 1 ? { conceptual: true as const } : {}), ...(min ? { minimo: min } : {}),
    ...(m & 4 ? { frena: 'promocion' as const } : {}), ...(m & 2 ? { opcional: true as const } : {}),
  };
  const e = { nombre: texto(nombre), tipo: TIPOS[entero(tipo, 0, TIPOS.length - 1, 0)]!, ...(i >= 0 ? { parte: i } : {}), ...(porcentaje ? { peso: porcentaje } : {}), ...reglas };
  exigir(errorDeEvaluacion({ ...e, parte: undefined, nota: null }) === null);
  return e;
}

/** Con la misma lectura que «Cómo se aprueba» del editor. */
function leerAprobar(x: unknown, conPartes: boolean): Pick<Compartido, 'criterio' | 'deCatedra'> {
  if (x === 0) return {};
  const [pc, pp, rc, rp, instancias, catedra] = lista(x, 4, 6);
  const nivel = (cada: unknown, promedio: unknown) => {
    const c = numero(cada);
    const p = numero(promedio);
    const modo: Modo | null = c && p ? 'ambas' : c ? 'cada' : p ? 'promedio' : null;
    return { modo, cada: String(c), promedio: String(p) };
  };
  const total = entero(instancias, 0, 60, 0);
  const criterio = leerCriterio({ promocion: nivel(pc, pp), regular: nivel(rc, rp), instancias: total ? String(total) : '' }, !conPartes);
  exigir(typeof criterio !== 'string');
  return { criterio, ...(entero(catedra, 0, 1, 0) ? { deCatedra: true as const } : {}) };
}

function leerPartes(x: unknown): ParteCompartida[] {
  const partes = lista(x, 0, MAX_PARTES).map(leerParte);
  const catedra = partes.flatMap(p => (p.catedra === undefined ? [] : [p.catedra]));
  // O ninguna o todas son de la regla, sin repetir; la de puntos va sola
  exigir(!catedra.length || (catedra.length === partes.length && new Set(catedra).size === catedra.length));
  exigir(!catedra.includes('puntos') || partes.length === 1);
  return partes;
}

function leerContenido(x: unknown[]): Compartido {
  const [, nombre, materia, lasPartes, lasEvaluaciones, minimo, aprobar] = lista(x, 7, 7);
  exigir(typeof materia === 'string' && materia.length <= MAX_NOMBRE && /^[a-z0-9-]+$/.test(materia));
  const partes = leerPartes(lasPartes);
  const evaluaciones = lista(lasEvaluaciones, 0, MAX_EVALUACIONES).map(e => leerEvaluacion(e, partes.length));
  exigir(partes.length || evaluaciones.length);
  const m = numero(minimo);
  exigir(partes.length || m === 0);
  return {
    nombre: texto(nombre), materiaId: materia, partes, evaluaciones,
    ...(m === -1 ? { sinMinimo: true as const } : m ? { minimoParte: m } : {}),
    ...leerAprobar(aprobar, partes.length > 0),
  };
}

/** Las reglas del editor: se arma como al recibirlo, en una cursada vacía, y se intenta guardar. */
function sePuedeGuardar(compartido: Compartido): boolean {
  let n = 0;
  const nuevoId = () => `x${++n}`;
  const vacia: Cursada = { id: 'x', ciclo: 2000, cuatrimestre: '1C', resultado: 'cursando' };
  const b = aplicarPartida(borradorDe(vacia), vacia, partidaDeEnlace(compartido), nuevoId);
  return armar(b, vacia, undefined, nuevoId).ok;
}

export function leerEnlace(s: string): Leido {
  const invalido = { ok: false as const, error: ENLACE_INVALIDO };
  if (!s || s.length > LARGO_MAXIMO || !/^[A-Za-z0-9_-]+$/.test(s)) return invalido;
  try {
    const bytes = Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
    const x: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (Array.isArray(x) && Number.isInteger(x[0]) && x[0] > VERSION) return { ok: false, error: ENLACE_NUEVO };
    if (!Array.isArray(x) || x[0] !== VERSION) return invalido;
    const compartido = leerContenido(x);
    return sePuedeGuardar(compartido) ? { ok: true, compartido } : invalido;
  } catch {
    // Base64, UTF-8 o JSON rotos, o algo que no pasó la revisión
    return invalido;
  }
}

/** El enlace dentro de lo que alguien pegó (puede venir con el resto del mensaje). */
export function enlaceEn(pegado: string): string | null {
  return /#\/usar\?s=([A-Za-z0-9_-]+)/.exec(pegado.slice(0, LARGO_MAXIMO * 2))?.[1] ?? null;
}

// ---------- Usar ----------

/** Lo que trae el enlace como punto de partida del editor. `regla`: la de la materia donde se usa, si es la misma. */
export function partidaDeEnlace(enlace: Compartido, regla?: ReglaCursada): Partida {
  return { tipo: 'enlace', enlace, regla, clave: 'enlace', nombre: enlace.nombre, detalle: '' };
}

/** Para «Tus sistemas». null si no dice cómo se aprueba, o si es por puntos (un sistema no lo guarda). */
export function sistemaDeEnlace(x: Compartido, id: Id): SistemaNotas | null {
  if (!x.criterio || x.partes.some(p => p.catedra === 'puntos')) return null;
  const partes = x.partes.map(({ catedra: _, ...p }) => p);
  return { id, nombre: x.nombre, evaluaciones: structuredClone(x.evaluaciones), ...(partes.length ? { partes } : {}), criterio: structuredClone(x.criterio) };
}

// ---------- Mientras no hay perfil ----------

// Dura lo que la pestaña. Sin sessionStorage (bloqueado), queda el # de la dirección
const CLAVE = 'regu:enlace';

export function dejarPendiente(s: string): void {
  try { sessionStorage.setItem(CLAVE, s.slice(0, LARGO_MAXIMO)); } catch { /* no hay dónde */ }
}

export function pendiente(): string | null {
  try { return sessionStorage.getItem(CLAVE); } catch { return null; }
}

export function olvidarPendiente(): void {
  try { sessionStorage.removeItem(CLAVE); } catch { /* no hay dónde */ }
}
