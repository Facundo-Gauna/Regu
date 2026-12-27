// El enlace para compartir cómo se califica una cursada. Formato propio, compacto y con versión (no es el guardado):
//
//   [1, nombre, materia, partes, evaluaciones, mínimo por parte, cómo se aprueba, regla]
//   partes:       [nombre, peso, mejores, cátedra]   (cátedra: n = parte n de la regla, desde 1; -1 = puntos; 0 = propia)
//   evaluaciones: [nombre, tipo, parte, porcentaje, marcas, mínimo]   (marcas: 1 conceptual, 2 opcional, 4 frena)
//   mínimo:       0 sin decir, -1 no se pide, o la nota
//   aprobar:      0, o [promo en cada, promo promedio, regular en cada, regular promedio, instancias, origen]
//                 (origen: 0 lo fijó la persona, 1 la regla de la cátedra, 2 por defecto, sin confirmar)
//   regla:        0, o la huella de la regla sin la que no se puede usar (partes de cátedra, o lo que un criterio no dice)
//
// Los valores por defecto del final de cada lista se omiten. Va en base64url de UTF-8.
//
// Nunca lleva notas, resultados, fechas, ids, horarios ni datos del perfil: se arma eligiendo campo por campo. Al leer no
// se confía en nada, y algo que no se entiende se rechaza entero.

import type { CriterioAprobacion, Cursada, Evaluacion, Id, ReglaCursada, SistemaNotas, TipoEvaluacion } from '../motor/tipos.ts';
import { aplicarPartida, armar, borradorDe, leerCriterio, type Modo, type Partida } from './editor-notas.ts';
import { criterioDeRegla, huella, sinEstricto } from './enlace-regla.ts';
import { estructuraDeCatedra } from './estructura.ts';
import { errorDeEvaluacion, PARTE_PUNTOS, reemplazaA } from './opciones.ts';
import { reglaEnCursada, seguimientoCursada, umbralesDeRegla } from './seguimiento.ts';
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
  /** De dónde sale el criterio si no lo fijó la persona. */
  origen?: Origen;
  /** La huella de la regla sin la que no se puede usar. */
  soloRegla?: string;
}

export type Origen = 'catedra' | 'sin-confirmar';
const ORIGENES = [undefined, 'catedra', 'sin-confirmar'] as const;

export type Leido = { ok: true; compartido: Compartido } | { ok: false; error: string };
export type Enlace = { ok: true; s: string; compartido: Compartido } | { ok: false; error: string };

// ---------- Armar ----------

/** Saca los valores por defecto del final. */
function recortar(valores: unknown[], porDefecto: unknown[], minimo: number): unknown[] {
  let n = valores.length;
  while (n > minimo && valores[n - 1] === porDefecto[n - 1]) n--;
  return valores.slice(0, n);
}

interface Aprobar { criterio?: CriterioAprobacion | undefined; origen?: Origen | undefined; soloRegla?: string; catedra: number[] }

/** Con partes: lo que fijó la persona, o las notas con las que se le está calculando. */
function aprobarPartes(c: Cursada, regla: ReglaCursada | undefined, materiaId: Id): Aprobar {
  if (c.criterio) return { criterio: c.criterio, catedra: [] };
  const { umbrales, origenUmbrales } = seguimientoCursada(c, regla, materiaId);
  const deRegla = origenUmbrales === 'planificacion' && !!umbralesDeRegla(regla);
  const de = (nivel: 'promocion' | 'regular') => ({ promedioMin: deRegla ? sinEstricto(umbrales[nivel], regla![nivel]?.estricto) : umbrales[nivel] });
  return { criterio: { promocion: de('promocion'), regular: de('regular') }, origen: deRegla ? 'catedra' : c.umbrales ? undefined : 'sin-confirmar', catedra: [] };
}

/**
 * Lo que se manda de cómo se aprueba: lo mismo que está calculando la app de quien comparte. Con la estructura de la
 * cátedra decide su regla (lo propio no se usa); sin nada propio, con una lista, la regla de notas.
 */
function aprobarDe(c: Cursada, regla: ReglaCursada | undefined, materiaId: Id): Aprobar {
  const calcula = !!regla && reglaEnCursada(c, regla).modo === 'calcula';
  const ids = c.estructura?.partes.map(p => p.id) ?? [];
  if (ids.length) {
    if (!calcula || (regla!.tipo !== 'partes' && regla!.tipo !== 'puntos')) return aprobarPartes(c, regla, materiaId);
    const suyas = estructuraDeCatedra(regla!)!.estructura.partes.map(p => p.id);
    return { soloRegla: huella(regla!), catedra: ids.map(id => (regla!.tipo === 'puntos' ? -1 : suyas.indexOf(id) + 1)) };
  }
  if (c.criterio || !calcula) return { criterio: c.criterio, catedra: [] };
  const criterio = criterioDeRegla(regla!, queViajan(c));
  return criterio ? { criterio, origen: 'catedra', catedra: [] } : { soloRegla: huella(regla!), catedra: [] };
}

function escribirAprobar({ criterio, origen }: Aprobar, conPartes: boolean): unknown {
  if (!criterio) return 0;
  const { promocion: p, regular: r, instancias } = criterio;
  return recortar([p.cadaInstanciaMin ?? 0, p.promedioMin ?? 0, r.cadaInstanciaMin ?? 0, r.promedioMin ?? 0, conPartes ? 0 : (instancias ?? 0), ORIGENES.indexOf(origen)], [0, 0, 0, 0, 0, 0], 4);
}

/** Las que forman parte de la regla: sin recuperatorios y, con partes, sin las que quedaron fuera. */
function queViajan(c: Cursada): Evaluacion[] {
  const partes = c.estructura?.partes ?? [];
  return (c.evaluaciones ?? []).filter(e => e.tipo !== 'recuperatorio' && !e.reemplazaA && (!partes.length || partes.some(p => p.id === e.parte)));
}

/** Los nombres de lo que se queda: recuperatorios y lo que está sin parte. */
export function noViajan(c: Cursada): string[] {
  const van = new Set(queViajan(c));
  return (c.evaluaciones ?? []).filter(e => !van.has(e)).map(e => e.nombre);
}

/**
 * Por qué algo que se quedaría afuera cambiaría la regla de quien recibe: frena (aprobado o desaprobado, o mínima), o es
 * un recuperatorio que no reemplaza a ninguna y cuenta como una nota más.
 */
function problemaDeLoQueQueda(c: Cursada): string | null {
  const todas = c.evaluaciones ?? [];
  const van = new Set(queViajan(c));
  const conPartes = !!c.estructura?.partes.length;
  const puntos = !!c.estructura?.partes.some(p => p.id === PARTE_PUNTOS);
  for (const e of todas) {
    if (van.has(e) || e.opcional || reemplazaA(e, todas)) continue;
    const frena = !!e.conceptual || e.minimo !== undefined;
    const recu = e.tipo === 'recuperatorio' || !!e.reemplazaA;
    const enParte = conPartes && !!c.estructura!.partes.some(p => p.id === e.parte);
    if (recu && (frena || enParte || puntos)) return `«${e.nombre}» es un recuperatorio que no reemplaza a ninguna y cuenta: elegí cuál reemplaza o cambiale el tipo para compartir`;
    if (!recu && (frena || puntos)) return `«${e.nombre}» está sin parte y cuenta para aprobar: ponela en una parte en «Personalizar mis notas» para compartir`;
  }
  return null;
}

function problemaDeTamaño(partes: { nombre: string }[], evaluaciones: Evaluacion[]): string | null {
  if (!evaluaciones.length && !partes.length) return 'Todavía no hay evaluaciones para compartir';
  if (partes.length > MAX_PARTES) return `Se pueden compartir hasta ${MAX_PARTES} partes`;
  if (evaluaciones.length > MAX_EVALUACIONES) return `Se pueden compartir hasta ${MAX_EVALUACIONES} evaluaciones`;
  if ([...partes, ...evaluaciones].some(x => !seVe(x.nombre))) return 'Hay un nombre vacío o que no se ve: corregilo para compartirlo';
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
  const problema = problemaDeTamaño(partes, evaluaciones) ?? problemaDeLoQueQueda(c);
  if (problema) return { ok: false, error: problema };
  const aprobar = aprobarDe(c, regla, materiaId);
  if (partes.some(p => p.id === PARTE_PUNTOS) && !aprobar.catedra.length) {
    return { ok: false, error: 'Regu no tiene acá la regla por puntos de tu cátedra, así que no se puede compartir' };
  }
  const marcas = (e: Evaluacion) => (e.conceptual ? 1 : 0) | (e.opcional ? 2 : 0) | (e.frena ? 4 : 0);
  const s = base64url(JSON.stringify([
    VERSION,
    nombre.trim().slice(0, MAX_NOMBRE).trim(),
    materiaId,
    partes.map((p, i) => recortar([p.nombre.trim(), p.peso, p.mejores ?? 0, aprobar.catedra[i] ?? 0], ['', 0, 0, 0], 2)),
    evaluaciones.map(e => recortar([e.nombre.trim(), Math.max(0, TIPOS.indexOf(e.tipo)), partes.findIndex(p => p.id === e.parte), e.peso ?? 0, marcas(e), e.minimo ?? 0], ['', 0, -1, 0, 0, 0], 1)),
    c.estructura?.sinMinimo ? -1 : (c.estructura?.minimoParte ?? 0),
    escribirAprobar(aprobar, partes.length > 0),
    aprobar.soloRegla ?? 0,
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

/** Algo que se ve: no solo espacios, marcas de dirección, uniones de ancho cero o rellenos. */
const seVe = (x: string) => x.replace(/[\s\p{Cf}\p{Z}\p{M}\p{Default_Ignorable_Code_Point}\u2800]/gu, '') !== '';

function texto(x: unknown): string {
  exigir(typeof x === 'string' && x.length <= MAX_NOMBRE && !RAROS.test(x) && seVe(x));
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
function leerAprobar(x: unknown, conPartes: boolean): Pick<Compartido, 'criterio' | 'origen'> {
  if (x === 0) return {};
  const [pc, pp, rc, rp, instancias, deDonde] = lista(x, 4, 6);
  const nivel = (cada: unknown, promedio: unknown) => {
    const c = numero(cada);
    const p = numero(promedio);
    const modo: Modo | null = c && p ? 'ambas' : c ? 'cada' : p ? 'promedio' : null;
    return { modo, cada: String(c), promedio: String(p) };
  };
  const total = entero(instancias, 0, 60, 0);
  const criterio = leerCriterio({ promocion: nivel(pc, pp), regular: nivel(rc, rp), instancias: total ? String(total) : '' }, !conPartes);
  exigir(typeof criterio !== 'string');
  const origen = ORIGENES[entero(deDonde, 0, 2, 0)];
  return { criterio, ...(origen ? { origen } : {}) };
}

/** Las partes de cátedra piden su regla y no llevan criterio; las propias lo llevan y no piden regla. */
function leerRegla(x: unknown, partes: ParteCompartida[], aprobar: Pick<Compartido, 'criterio' | 'origen'>): Pick<Compartido, 'soloRegla'> {
  exigir(x === 0 || (typeof x === 'string' && /^[0-9a-z]{1,8}$/.test(x)));
  const deCatedra = partes.some(p => p.catedra !== undefined);
  if (partes.length) exigir(deCatedra ? x !== 0 && !aprobar.criterio : x === 0 && !!aprobar.criterio);
  else exigir(x === 0 || !aprobar.criterio);
  return x === 0 ? {} : { soloRegla: x as string };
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
  const [, nombre, materia, lasPartes, lasEvaluaciones, minimo, aprobar, regla] = lista(x, 8, 8);
  exigir(typeof materia === 'string' && materia.length <= MAX_NOMBRE && /^[a-z0-9-]+$/.test(materia));
  const partes = leerPartes(lasPartes);
  const evaluaciones = lista(lasEvaluaciones, 0, MAX_EVALUACIONES).map(e => leerEvaluacion(e, partes.length));
  exigir(partes.length || evaluaciones.length);
  const m = numero(minimo);
  exigir(partes.length || m === 0);
  const comoSeAprueba = leerAprobar(aprobar, partes.length > 0);
  return {
    nombre: texto(nombre), materiaId: materia, partes, evaluaciones,
    ...(m === -1 ? { sinMinimo: true as const } : m ? { minimoParte: m } : {}),
    ...comoSeAprueba,
    ...leerRegla(regla, partes, comoSeAprueba),
  };
}

/** Las reglas del editor: se arma como al recibirlo, en una cursada vacía, y se intenta guardar. */
function sePuedeGuardar(compartido: Compartido): boolean {
  let n = 0;
  const nuevoId = () => `x${++n}`;
  const vacia: Cursada = { id: 'x', ciclo: 2000, cuatrimestre: '1C', resultado: 'cursando' };
  // Lo de una cátedra se revisa como si fuera propio: acá no está su regla
  const { soloRegla: _, ...suelto } = compartido;
  const b = aplicarPartida(borradorDe(vacia), vacia, partidaDeEnlace(suelto), nuevoId);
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
export function partidaDeEnlace(enlace: Compartido, regla?: ReglaCursada, materiaId?: Id): Partida {
  return { tipo: 'enlace', enlace, regla, materiaId, clave: 'enlace', nombre: enlace.nombre, detalle: '' };
}

/** Para «Tus sistemas». null si no dice cómo se aprueba, o si depende de la regla de una cátedra. */
export function sistemaDeEnlace(x: Compartido, id: Id): SistemaNotas | null {
  if (!x.criterio || x.soloRegla) return null;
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
