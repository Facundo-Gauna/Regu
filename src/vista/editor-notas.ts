// El borrador de «Personalizar mis notas»: partes, evaluaciones y cómo se aprueba. Se edita sin tocar lo guardado y se
// guarda una sola vez. Sin DOM: las pantallas solo lo dibujan.

import type { CondicionNotas, CriterioAprobacion, Cursada, DatosUsuario, EstructuraCursada, Evaluacion, Id, ReglaCursada, SistemaNotas, TipoEvaluacion, Umbrales } from '../motor/tipos.ts';
import * as A from '../datos/acciones.ts';
import { estructuraDeCatedra, leerPorcentaje } from './estructura.ts';
import { aplicarPlantilla, plantillasPara, PLANTILLAS, type ClavePlantilla } from './plantillas.ts';
import { formatearNota, PARTE_PUNTOS, seguimientoCursada } from './seguimiento.ts';
import { aplicarSistema, describirCriterio, formaDeCursada, SISTEMAS_GENERICOS, type FormaNotas } from './sistemas.ts';

/** La única «parte» de una lista sin estructura: existe solo en el borrador. */
export const PARTE_LISTA = 'lista';

export interface ParteBorrador { id: Id; nombre: string; peso: string }
/** `parte` vacía: quedó «sin parte». El nombre y el porcentaje van como se escriben. */
export interface ItemBorrador { e: Evaluacion; nombre: string; peso: string; parte: Id }

export type Modo = 'cada' | 'promedio' | 'ambas';
export interface CamposNivel { modo: Modo | null; cada: string; promedio: string }
export interface CamposCriterio { promocion: CamposNivel; regular: CamposNivel; instancias: string }

export interface BorradorNotas {
  partes: ParteBorrador[];
  items: ItemBorrador[];
  /** Se guarda con estructura aunque sea una sola parte sin porcentajes. */
  conPartes: boolean;
  /** Nota para aprobar cada parte; vacío es la general, sin confirmar. */
  minimo: string;
  sinMinimo: boolean;
  referencias?: Umbrales;
  criterio: {
    /** De dónde parte: lo de la cursada, lo que venga por defecto, o el que trajo un punto de partida. */
    origen: 'cursada' | 'defecto' | 'elegido';
    elegido?: CriterioAprobacion;
    /** Lo que escribió la persona; null si no tocó nada. */
    campos: CamposCriterio | null;
  };
}

const numero = (t: string) => Number(t.replace(',', '.'));
const escribir = (n: number) => String(n).replace('.', ',');

export function borradorDe(c: Pick<Cursada, 'evaluaciones' | 'estructura'>): BorradorNotas {
  const estructura = c.estructura?.partes.length ? c.estructura : undefined;
  const partes = estructura
    ? estructura.partes.map(p => ({ id: p.id, nombre: p.nombre, peso: escribir(p.peso) }))
    : [{ id: PARTE_LISTA, nombre: 'Cursada', peso: '1' }];
  const ids = new Set(partes.map(p => p.id));
  const parteDe = (e: Evaluacion) => {
    if (!estructura) return PARTE_LISTA;
    return e.parte && ids.has(e.parte) ? e.parte : '';
  };
  return {
    partes,
    items: (c.evaluaciones ?? []).map(e => ({ e: { ...e }, nombre: e.nombre, peso: estructura && e.peso !== undefined ? escribir(e.peso) : '', parte: parteDe(e) })),
    conPartes: !!estructura,
    minimo: estructura?.minimoParte === undefined ? '' : escribir(estructura.minimoParte),
    sinMinimo: !!estructura?.sinMinimo,
    ...(estructura?.referencias ? { referencias: estructura.referencias } : {}),
    criterio: { origen: 'cursada', campos: null },
  };
}

// ---------- Lectura ----------

/** Un recuperatorio que reemplaza a otra no es un ítem: va en el lugar de la que reemplaza. */
export const esReemplazo = (b: BorradorNotas, x: ItemBorrador) =>
  x.e.tipo === 'recuperatorio' && !!x.e.reemplazaA && x.e.reemplazaA !== x.e.id && b.items.some(o => o.e.id === x.e.reemplazaA);

export const itemsDe = (b: BorradorNotas, parte: Id) => b.items.filter(x => x.parte === parte && !esReemplazo(b, x));
export const sueltas = (b: BorradorNotas) => itemsDe(b, '');
export const recuperatorioDe = (b: BorradorNotas, id: Id) => b.items.find(x => esReemplazo(b, x) && x.e.reemplazaA === id);
/** Una sola lista, sin partes a la vista. */
export const esLista = (b: BorradorNotas) => !b.conPartes && b.partes.length === 1 && b.items.every(x => x.parte !== '');

const conEstructura = (b: BorradorNotas) => !esLista(b) || b.items.some(x => x.peso.trim() !== '' && !esReemplazo(b, x));

/** «Suman 100 %», «Faltan 20 %»… o null si la parte no usa porcentajes. */
export function sumaDeParte(b: BorradorNotas, parte: Id): string | null {
  const items = itemsDe(b, parte);
  if (items.every(x => x.peso.trim() === '')) return null;
  const sinPeso = items.find(x => x.peso.trim() === '');
  if (sinPeso) return `Falta el porcentaje de ${sinPeso.nombre.trim() || 'una evaluación'}`;
  const suma = Math.round(items.reduce((s, x) => s + (numero(x.peso) || 0), 0) * 100) / 100;
  if (suma > 100) return `Te pasaste por ${formatearNota(suma - 100)} %`;
  if (suma < 100 && parte !== PARTE_PUNTOS) return `Faltan ${formatearNota(100 - suma)} %`;
  return `Suman ${formatearNota(suma)} %`;
}

// ---------- Cambios ----------

const buscar = (b: BorradorNotas, id: Id) => b.items.find(x => x.e.id === id);
const cambiarItems = (b: BorradorNotas, cambio: (x: ItemBorrador) => ItemBorrador): BorradorNotas => ({ ...b, items: b.items.map(cambio) });

export function editarItem(b: BorradorNotas, id: Id, cambio: { nombre?: string; peso?: string; tipo?: TipoEvaluacion }): BorradorNotas {
  const { tipo, ...resto } = cambio;
  return cambiarItems(b, x => (x.e.id === id ? { ...x, ...resto, e: tipo ? { ...x.e, tipo } : x.e } : x));
}

export function editarParte(b: BorradorNotas, id: Id, cambio: Partial<Omit<ParteBorrador, 'id'>>): BorradorNotas {
  return { ...b, partes: b.partes.map(p => (p.id === id ? { ...p, ...cambio } : p)) };
}

export function agregarItem(b: BorradorNotas, parte: Id, nuevoId: () => Id): BorradorNotas {
  const e: Evaluacion = { id: nuevoId(), nombre: '', tipo: 'otra', nota: null, ...(parte === PARTE_LISTA ? {} : { parte }) };
  return { ...b, items: [...b.items, { e, nombre: '', peso: '', parte }] };
}

export function agregarParte(b: BorradorNotas, nuevoId: () => Id): BorradorNotas {
  return { ...b, partes: [...b.partes, { id: nuevoId(), nombre: `Parte ${b.partes.length + 1}`, peso: '1' }] };
}

/** Sube (-1) o baja (1) un lugar dentro de su parte. */
export function mover(b: BorradorNotas, id: Id, paso: -1 | 1): BorradorNotas {
  const x = buscar(b, id);
  if (!x) return b;
  const vecinos = itemsDe(b, x.parte);
  const otro = vecinos[vecinos.indexOf(x) + paso];
  return otro ? cambiarItems(b, y => (y === x ? otro : y === otro ? x : y)) : b;
}

/** «Parcial 1» → «Parcial 2» (o el primero libre); sin número al final, « 2». */
function nombreDeCopia(nombre: string, usados: Set<string>): string {
  let corte = nombre.length;
  while (corte > 0 && '0123456789'.includes(nombre[corte - 1]!)) corte--;
  const conNumero = corte < nombre.length;
  const base = conNumero ? nombre.slice(0, corte) : `${nombre} `;
  let n = conNumero ? Number(nombre.slice(corte)) + 1 : 2;
  while (usados.has(`${base}${n}`.toLowerCase())) n++;
  return `${base}${n}`;
}

export function duplicar(b: BorradorNotas, id: Id, nuevoId: () => Id): BorradorNotas {
  const i = b.items.findIndex(x => x.e.id === id);
  const x = b.items[i];
  if (!x) return b;
  const nombre = nombreDeCopia(x.nombre.trim(), new Set(b.items.map(o => o.nombre.trim().toLowerCase())));
  const e: Evaluacion = { ...x.e, id: nuevoId(), nombre, nota: null };
  delete e.fecha;
  delete e.reemplazaA;
  return { ...b, items: b.items.toSpliced(i + 1, 0, { ...x, e, nombre }) };
}

/** El porcentaje de la parte anterior no vale en la nueva. El recuperatorio acompaña a la suya. */
export function cambiarDeParte(b: BorradorNotas, id: Id, parte: Id): BorradorNotas {
  if (buscar(b, id)?.parte === parte) return b;
  const recu = recuperatorioDe(b, id);
  return cambiarItems(b, x => (x.e.id === id || x === recu ? { ...x, parte, peso: '' } : x));
}

/** Saca de sus partes: lo vacío se va; lo que tiene nota queda «sin parte». Nunca se borra una nota. */
function soltar(b: BorradorNotas, ids: Set<Id>): BorradorNotas {
  // En una lista no hay «sin parte»: un recuperatorio con nota se queda donde está
  const lista = esLista(b);
  const items = b.items.flatMap(x => {
    const tocado = ids.has(x.e.id) || (esReemplazo(b, x) && ids.has(x.e.reemplazaA!));
    if (!tocado) return [x];
    if (x.e.nota === null) return [];
    if (lista) return [x];
    const e = { ...x.e };
    delete e.parte;
    delete e.peso;
    return [{ ...x, e, parte: '', peso: '' }];
  });
  return { ...b, items };
}

export function sacar(b: BorradorNotas, id: Id): { borrador: BorradorNotas; aviso?: string } {
  const x = buscar(b, id);
  if (!x) return { borrador: b };
  if (x.e.nota === null) return { borrador: soltar(b, new Set([id])) };
  const nombre = x.nombre.trim() || x.e.nombre;
  if (esLista(b) || !x.parte) return { borrador: b, aviso: `«${nombre}» tiene nota: no se saca desde acá. Si querés borrarla, hacelo desde tus notas.` };
  return { borrador: soltar(b, new Set([id])), aviso: `«${nombre}» tiene nota: quedó «sin parte» y no cuenta.` };
}

export function quitarParte(b: BorradorNotas, id: Id): { borrador: BorradorNotas; conNota: number } {
  const suyas = itemsDe(b, id);
  const borrador = soltar(b, new Set(suyas.map(x => x.e.id)));
  return { borrador: { ...borrador, partes: borrador.partes.filter(p => p.id !== id) }, conNota: suyas.filter(x => x.e.nota !== null).length };
}

/** Una sola lista sin porcentajes. Las notas quedan todas. */
export function aListaSimple(b: BorradorNotas): BorradorNotas {
  return {
    partes: [{ id: PARTE_LISTA, nombre: 'Cursada', peso: '1' }],
    items: b.items.map(x => ({ ...x, parte: PARTE_LISTA, peso: '' })),
    conPartes: false,
    minimo: '',
    sinMinimo: false,
    criterio: b.criterio,
  };
}

/** Partes iguales con dos decimales; el resto va a la última para que sume 100 exacto. */
export function repartir(b: BorradorNotas, parte: Id): BorradorNotas {
  const items = itemsDe(b, parte);
  if (!items.length) return b;
  const cada = Math.floor(10000 / items.length);
  const ultima = 10000 - cada * (items.length - 1);
  const pesos = new Map(items.map((x, i) => [x.e.id, escribir((i === items.length - 1 ? ultima : cada) / 100)]));
  return cambiarItems(b, x => (pesos.has(x.e.id) ? { ...x, peso: pesos.get(x.e.id)! } : x));
}

// ---------- Cómo se aprueba ----------

const modoDe = (c: CondicionNotas | undefined): Modo | null => {
  if (!c) return null;
  if (c.cadaInstanciaMin === undefined) return 'promedio';
  return c.promedioMin === undefined ? 'cada' : 'ambas';
};

const camposNivel = (c: CondicionNotas | undefined, porDefecto: number): CamposNivel => ({
  modo: modoDe(c),
  cada: String(c?.cadaInstanciaMin ?? c?.promedioMin ?? porDefecto),
  promedio: String(c?.promedioMin ?? c?.cadaInstanciaMin ?? porDefecto),
});

/** El criterio y las notas de color de los que parte el borrador. */
function criterioDePartida(b: BorradorNotas, c: Cursada): Pick<Cursada, 'criterio' | 'umbrales'> {
  if (b.criterio.origen === 'defecto') return {};
  if (b.criterio.origen === 'elegido') return { criterio: b.criterio.elegido };
  return { criterio: c.criterio, umbrales: c.umbrales };
}

function estructuraDe(b: BorradorNotas): EstructuraCursada | null {
  if (!conEstructura(b)) return null;
  // Una lista con porcentajes no inventa un mínimo por parte que antes no tenía
  const sinMinimo = b.sinMinimo || (b.partes.length === 1 && b.partes[0]!.id === PARTE_LISTA);
  return {
    partes: b.partes.map(p => ({ id: p.id, nombre: p.nombre.trim(), peso: numero(p.peso) })),
    ...(b.minimo.trim() === '' ? {} : { minimoParte: numero(b.minimo) }),
    ...(sinMinimo ? { sinMinimo: true } : {}),
    ...(b.referencias ? { referencias: b.referencias } : {}),
  };
}

function camposBase(b: BorradorNotas, c: Cursada, regla: ReglaCursada | undefined, materiaId?: Id): CamposCriterio {
  const s = seguimientoCursada({ evaluaciones: [], estructura: estructuraDe(b) ?? undefined, ...criterioDePartida(b, c) }, regla, materiaId);
  return {
    promocion: camposNivel(s.criterio?.promocion, s.umbrales.promocion),
    regular: camposNivel(s.criterio?.regular, s.umbrales.regular),
    instancias: String(s.criterio?.instancias ?? ''),
  };
}

/** Lo que muestran los campos de «Cómo se aprueba». */
export const camposCriterio = (b: BorradorNotas, c: Cursada, regla: ReglaCursada | undefined, materiaId?: Id): CamposCriterio => b.criterio.campos ?? camposBase(b, c, regla, materiaId);

export const conCriterio = (b: BorradorNotas, campos: CamposCriterio): BorradorNotas => ({ ...b, criterio: { ...b.criterio, campos } });

/** Volver a lo que traía por defecto (la regla de la cátedra o el valor por defecto). */
export const criterioPorDefecto = (b: BorradorNotas): BorradorNotas => ({ ...b, criterio: { origen: 'defecto', campos: null } });

const enRango = (n: number) => n >= 1 && n <= 10;

function condicion(n: CamposNivel): CondicionNotas | null {
  const r: CondicionNotas = {};
  if (n.modo !== 'promedio') r.cadaInstanciaMin = numero(n.cada);
  if (n.modo !== 'cada') r.promedioMin = numero(n.promedio);
  return Object.values(r).every(enRango) ? r : null;
}

const techo = (c: CondicionNotas) => c.promedioMin ?? c.cadaInstanciaMin!;

function leerCriterio(campos: CamposCriterio, sinEstructura: boolean): CriterioAprobacion | string {
  const { promocion, regular, instancias } = campos;
  if (!promocion.modo || !regular.modo) return 'Elegí qué se pide para promocionar y para regularizar';
  const p = condicion(promocion);
  const r = condicion(regular);
  if (!p || !r) return 'Las notas van de 1 a 10';
  if (techo(r) > techo(p)) return 'Para regularizar no se puede pedir más que para promocionar';
  const total = instancias.trim() === '' ? undefined : Number(instancias);
  if (total !== undefined && !(Number.isInteger(total) && total > 0 && total <= 60)) return 'La cantidad de notas es un número entero';
  return { promocion: p, regular: r, ...(total !== undefined && sinEstructura ? { instancias: total } : {}) };
}

// ---------- Guardar ----------

/** Dos datos iguales aunque las claves estén en otro orden: así guardar sin cambios no cambia nada. */
export function mismosDatos(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const claves = Object.keys(x);
  return claves.length === Object.keys(y).length && claves.every(k => k in y && mismosDatos(x[k], y[k]));
}

/** El criterio a guardar: undefined no toca nada (lo «sin confirmar» no pasa a ser propio). */
function criterioAGuardar(b: BorradorNotas, c: Cursada, regla: ReglaCursada | undefined, sinEstructura: boolean, materiaId?: Id): CriterioAprobacion | null | undefined | string {
  const campos = b.criterio.campos;
  if (campos && JSON.stringify(campos) !== JSON.stringify(camposBase(b, c, regla, materiaId))) return leerCriterio(campos, sinEstructura);
  if (b.criterio.origen === 'elegido') return b.criterio.elegido;
  return b.criterio.origen === 'defecto' ? null : undefined;
}

function errorDePesos(items: ItemBorrador[], parte: Id, prefijo: string): string | null {
  const conPeso = items.filter(x => x.peso.trim() !== '');
  if (!conPeso.length) return null;
  if (conPeso.length < items.length) return `${prefijo}poné porcentaje en todas o en ninguna`;
  if (conPeso.some(x => leerPorcentaje(x.peso) === null)) return `${prefijo}cada porcentaje va de 1 a 100`;
  const suma = conPeso.reduce((s, x) => s + numero(x.peso), 0);
  const falta = parte !== PARTE_PUNTOS && suma < 100 - 0.01;
  return falta || suma > 100 + 0.01 ? `${prefijo}los porcentajes suman ${formatearNota(suma)}, tienen que sumar 100` : null;
}

function errorDeParte(b: BorradorNotas, p: ParteBorrador): string | null {
  const lista = esLista(b);
  if (!lista && !p.nombre.trim()) return 'Todas las partes necesitan un nombre';
  if (b.partes.length > 1 && !(numero(p.peso) > 0)) return `«${p.nombre}»: el peso tiene que ser mayor que cero`;
  const prefijo = lista ? '' : `«${p.nombre}»: `;
  const items = itemsDe(b, p.id);
  if (items.some(x => !x.nombre.trim())) return prefijo ? `${prefijo}todas las evaluaciones necesitan un nombre` : 'Todas las evaluaciones necesitan un nombre';
  const error = errorDePesos(items, p.id, prefijo);
  if (!error || prefijo) return error;
  return error.charAt(0).toUpperCase() + error.slice(1);
}

function errorDe(b: BorradorNotas): string | null {
  for (const p of b.partes) {
    const error = errorDeParte(b, p);
    if (error) return error;
  }
  return b.minimo.trim() === '' || enRango(numero(b.minimo)) ? null : 'El mínimo por parte va de 1 a 10';
}

function evaluacionGuardada(b: BorradorNotas, x: ItemBorrador, idDe: (parte: Id) => Id, ids: Set<Id>): Evaluacion {
  const e: Evaluacion = { ...x.e, nombre: x.nombre.trim() || x.e.nombre };
  if (e.reemplazaA && !ids.has(e.reemplazaA)) delete e.reemplazaA;
  if (esReemplazo(b, x)) {
    // El recuperatorio cargado sin parte sigue sin ella; el que la tenía, acompaña a la suya
    if (!x.e.parte) return e;
    if (idDe(x.parte) !== x.e.parte) delete e.peso;
    if (x.parte) e.parte = idDe(x.parte);
    else delete e.parte;
    return e;
  }
  delete e.peso;
  if (!x.parte) return e;
  e.parte = idDe(x.parte);
  if (x.peso.trim() !== '') e.peso = numero(x.peso);
  return e;
}

const datosDe = (c: Cursada): DatosUsuario => ({
  perfil: { planId: '', calendarioId: '', anioIngreso: 0 },
  materias: [{ materiaId: '', cursadas: [c], finales: [] }],
  electivasElegidas: [],
  requisitos: [],
});
const cursadaDe = (d: DatosUsuario) => d.materias[0]!.cursadas[0]!;

export type Armado = { ok: true; guardado: A.NotasGuardadas; previa: Cursada } | { ok: false; error: string };

/** Valida y arma lo que se guarda, y cómo quedaría la cursada. */
export function armar(b: BorradorNotas, c: Cursada, regla: ReglaCursada | undefined, nuevoId: () => Id, materiaId?: Id): Armado {
  const error = errorDe(b);
  if (error) return { ok: false, error };
  const base = estructuraDe(b);
  const criterio = criterioAGuardar(b, c, regla, !base, materiaId);
  if (typeof criterio === 'string') return { ok: false, error: criterio };
  const idLista = base && b.partes.some(p => p.id === PARTE_LISTA) ? nuevoId() : PARTE_LISTA;
  const idDe = (parte: Id) => (parte === PARTE_LISTA ? idLista : parte);
  const ids = new Set(b.items.map(x => x.e.id));
  // Sin estructura, las partes y los porcentajes los saca guardarEstructura
  const evaluaciones = b.items.map(x => (base ? evaluacionGuardada(b, x, idDe, ids) : { ...x.e, nombre: x.nombre.trim() || x.e.nombre }));
  for (const e of evaluaciones) if (e.reemplazaA && !ids.has(e.reemplazaA)) delete e.reemplazaA;
  const estructura = base && { ...base, partes: base.partes.map(p => ({ ...p, id: idDe(p.id) })) };
  const guardado = { estructura, evaluaciones, ...(criterio === undefined ? {} : { criterio }) };
  return { ok: true, guardado, previa: cursadaDe(A.guardarNotas(datosDe(c), '', c.id, guardado)) };
}

// ---------- Puntos de partida ----------

export type Partida = {
  clave: string;
  nombre: string;
  detalle: string;
  sinConfirmar?: boolean;
  /** Id de un sistema propio, que además se puede borrar. */
  propio?: Id;
} & (
  | { tipo: 'regla'; regla: ReglaCursada }
  | { tipo: 'plantilla'; plantilla: ClavePlantilla }
  | { tipo: 'sistema'; sistema: SistemaNotas }
  | { tipo: 'forma'; forma: FormaNotas; criterio?: CriterioAprobacion }
);
export interface GrupoPartida { titulo: string; opciones: Partida[] }

const deSistema = (sistema: SistemaNotas): Partida => ({
  tipo: 'sistema', sistema, clave: `sistema-${sistema.id}`, nombre: sistema.nombre,
  detalle: `${sistema.evaluaciones.map(e => e.nombre).join(', ')}. ${describirCriterio(sistema.criterio)}`,
});

const dePlantilla = (p: (typeof PLANTILLAS)[number]): Partida => ({
  tipo: 'plantilla', plantilla: p.clave, clave: `plantilla-${p.clave}`, nombre: p.nombre, detalle: p.detalle, ...(p.materiaId ? { sinConfirmar: true } : {}),
});

/** La regla sirve de partida si arma partes, o si es de notas y dice las dos condiciones. */
function deRegla(regla: ReglaCursada | undefined): Partida[] {
  if (!regla || !(estructuraDeCatedra(regla) || (regla.tipo === 'notas' && regla.promocion && regla.regular))) return [];
  return [{ tipo: 'regla', regla, clave: 'regla', nombre: 'La regla de tu cátedra', detalle: regla.resumen, sinConfirmar: regla.verificar.length > 0 }];
}

function deOtrasMaterias(d: DatosUsuario, materiaId: Id, nombreDe: (id: Id) => string): Partida[] {
  return d.materias.flatMap(m => {
    const c = m.materiaId === materiaId ? undefined : m.cursadas.findLast(x => x.evaluaciones?.length);
    if (!c) return [];
    const forma = formaDeCursada(c);
    return [{ tipo: 'forma' as const, forma, ...(c.criterio ? { criterio: c.criterio } : {}), clave: `materia-${m.materiaId}`, nombre: nombreDe(m.materiaId), detalle: forma.evaluaciones.map(e => e.nombre).join(', ') }];
  });
}

export function puntosDePartida(d: DatosUsuario, materiaId: Id, regla: ReglaCursada | undefined, nombreDe: (id: Id) => string): GrupoPartida[] {
  const plantillas = plantillasPara(materiaId);
  return [
    { titulo: 'De tu cátedra', opciones: [...deRegla(regla), ...plantillas.filter(p => p.materiaId).map(dePlantilla)] },
    { titulo: 'Tus sistemas', opciones: (d.sistemasNotas ?? []).map(s => ({ ...deSistema(s), propio: s.id })) },
    { titulo: 'De otra materia tuya', opciones: deOtrasMaterias(d, materiaId, nombreDe) },
    { titulo: 'Comunes', opciones: [...SISTEMAS_GENERICOS.map(deSistema), ...plantillas.filter(p => !p.materiaId).map(dePlantilla)] },
  ].filter(g => g.opciones.length);
}

/** El borrador que queda al usar un punto de partida sobre la cursada armada, con las mismas acciones de siempre. */
function cursadaCon(actual: Cursada, p: Exclude<Partida, { tipo: 'plantilla' }>, nuevoId: () => Id): { cursada: Cursada; criterio: BorradorNotas['criterio'] | null } {
  const d = datosDe(actual);
  const elegido = (c: Cursada) => ({ cursada: c, criterio: { origen: 'elegido' as const, elegido: c.criterio, campos: null } });
  const porDefecto = (c: Cursada) => ({ cursada: c, criterio: { origen: 'defecto' as const, campos: null } });
  if (p.tipo === 'sistema') return elegido(cursadaDe(A.usarSistemaNotas(d, '', actual.id, p.sistema, nuevoId)));
  if (p.tipo === 'regla') {
    // Una regla de notas se calcula sobre la lista simple y sin criterio propio
    const usada = estructuraDeCatedra(p.regla) ? A.usarEstructuraDeRegla(d, '', actual.id, p.regla, nuevoId) : A.guardarEstructura(d, '', actual.id, null, actual.evaluaciones ?? []);
    return porDefecto(cursadaDe(usada));
  }
  const sistema = { id: '', nombre: '', ...p.forma, criterio: p.criterio ?? { promocion: {}, regular: {} } };
  if (p.criterio) return elegido(cursadaDe(A.usarSistemaNotas(d, '', actual.id, sistema, nuevoId)));
  const r = aplicarSistema(actual, sistema, nuevoId);
  return { cursada: cursadaDe(A.guardarEstructura(d, '', actual.id, r.estructura, r.evaluaciones)), criterio: null };
}

/** Carga el borrador con un punto de partida, sin guardar. Las notas cargadas se conservan. */
export function aplicarPartida(b: BorradorNotas, c: Cursada, p: Partida, nuevoId: () => Id): BorradorNotas {
  if (p.tipo === 'plantilla' && p.plantilla === 'lista') return aListaSimple(b);
  const evaluaciones = b.items.map(x => ({ ...x.e, nombre: x.nombre.trim() || x.e.nombre }));
  const actual: Cursada = { ...c, ...criterioDePartida(b, c), evaluaciones, estructura: estructuraDe(b) ?? undefined };
  if (p.tipo === 'plantilla') {
    const r = aplicarPlantilla(p.plantilla, evaluaciones, nuevoId);
    return { ...borradorDe(r), criterio: b.criterio };
  }
  const { cursada, criterio } = cursadaCon(actual, p, nuevoId);
  return { ...borradorDe(cursada), criterio: criterio ?? b.criterio };
}

// ---------- Borrador sin guardar ----------

// En memoria: cerrar la hoja sin guardar no pierde lo escrito mientras la app siga abierta
const memoria = new Map<string, { firma: string; borrador: BorradorNotas }>();

export function recordarBorrador(clave: string, c: Cursada, borrador: BorradorNotas): void {
  if (JSON.stringify(borrador) === JSON.stringify(borradorDe(c))) memoria.delete(clave);
  else memoria.set(clave, { firma: JSON.stringify(c), borrador });
}

/** El borrador sin guardar de esa cursada; si la cursada cambió por otro lado, se tira. */
export function recuperarBorrador(clave: string, c: Cursada): BorradorNotas | null {
  const previo = memoria.get(clave);
  if (previo?.firma === JSON.stringify(c)) return previo.borrador;
  memoria.delete(clave);
  return null;
}

export const olvidarBorrador = (clave: string) => void memoria.delete(clave);
