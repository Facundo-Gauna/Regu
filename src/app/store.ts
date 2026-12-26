// Estado de la app: datos del usuario, preferencias y modo. Un store mínimo (sin librerías) con persistencia.
//
// - Cada cambio actualiza el estado en el momento y empieza a guardarse en ese mismo instante (en orden), para que cerrar
//   o recargar la app enseguida no lo pierda.
// - Modo ejemplo: datos de un estudiante de ejemplo en memoria; nunca se toca lo guardado.

import { useEffect, useRef, useState } from 'preact/hooks';
import type { DatosUsuario, Fecha } from '../motor/tipos.ts';
import { AlmacenMemoria, type Almacen, type Preferencias } from '../datos/almacen.ts';
import { usuarioVacio } from '../datos/backup.ts';
import { datosEjemplo } from '../datos/ejemplo.ts';
import { fechaLocal } from '../datos/hoy.ts';
import { callar } from '../vista/evaluaciones-agenda.ts';
import { crearAlmacen } from './almacen-idb.ts';
import { borrarBorrador } from './borrador.ts';
import { borrarCuestionario } from './cuestionario-guardado.ts';


/** Tope de ids descartados que se recuerdan (los más viejos ya no vuelven a aparecer: tienen el período en el id). */
const MAX_DESCARTADOS = 60;

export interface EstadoApp {
  cargando: boolean;
  /** Error al leer lo guardado: los datos existen pero no se pudieron interpretar. */
  errorCarga?: string;
  datos: DatosUsuario | null;
  prefs: Preferencias;
  /** Día de la visita anterior a esta, leído antes de registrar la de hoy. null = primera visita. */
  visitaAnterior: Fecha | null;
  modo: 'normal' | 'ejemplo';
  /** Los datos sobreviven al cierre de la app (IndexedDB disponible). */
  persistente: boolean;
  /** El navegador aceptó guardar de forma persistente (no la borra por falta de espacio). */
  almacenamientoProtegido: boolean | null;
  errorGuardado?: string;
  /** No se pudo leer lo que guardó otra pestaña: lo que hay en pantalla puede estar viejo y conviene recargar. */
  errorOtraPestania?: string;
  /** "Hoy" real (cambia a medianoche). La fecha efectiva puede estar simulada en las preferencias. */
  hoyReal: Fecha;
  actualizacionDisponible: boolean;
  /** El último cambio grande, que se puede deshacer mientras nada más cambie los datos. No se guarda. */
  deshacer?: { texto: string; anterior: DatosUsuario; despues: DatosUsuario };
}

let estado: EstadoApp = {
  cargando: true,
  datos: null,
  prefs: {},
  visitaAnterior: null,
  modo: 'normal',
  persistente: false,
  almacenamientoProtegido: null,
  hoyReal: fechaLocal(),
  actualizacionDisponible: false,
};

let almacen: Almacen = new AlmacenMemoria();
let almacenReal: Almacen | null = null;
let colaGuardado: Promise<void> = Promise.resolve();
let aplicarActualizacion: (() => void) | null = null;
const oyentes = new Set<() => void>();
/** Se incrementa en cada cambio: permite detectar los que ocurren entre el render y la suscripción. */
let version = 0;

function emitir(parcial: Partial<EstadoApp>): void {
  estado = { ...estado, ...parcial };
  // Cualquier otro cambio de datos deja viejo el «Deshacer»
  if (estado.deshacer && estado.datos !== estado.deshacer.despues) estado.deshacer = undefined;
  version++;
  for (const o of oyentes) o();
}

export function useStore(): EstadoApp {
  const [, setN] = useState(0);
  const versionVista = useRef(version);
  versionVista.current = version;
  useEffect(() => {
    const oyente = () => setN(n => n + 1);
    oyentes.add(oyente);
    // Si el estado cambió después de renderizar y antes de suscribirnos, nos lo habríamos perdido.
    if (version !== versionVista.current) oyente();
    return () => void oyentes.delete(oyente);
  }, []);
  return estado;
}

/** Lectura directa del estado, fuera de un componente. */
export function obtenerEstado(): EstadoApp {
  return estado;
}

/** Se resuelve cuando terminaron de escribirse todos los cambios pendientes. */
export function esperarGuardado(): Promise<void> {
  return colaGuardado;
}

export function fechaEfectiva(s: Pick<EstadoApp, 'prefs' | 'hoyReal'>): Fecha {
  return s.prefs.fechaSimulada ?? s.hoyReal;
}

// ---------- Inicio ----------

export async function iniciar(opciones: { ejemplo: boolean }): Promise<void> {
  iniciarRelojDeFecha();
  if (opciones.ejemplo) {
    almacen = new AlmacenMemoria(datosEjemplo());
    emitir({ cargando: false, modo: 'ejemplo', datos: datosEjemplo(), persistente: false });
    return;
  }
  almacenReal = await crearAlmacen();
  almacen = almacenReal;
  abrirCanal();
  try {
    const [datos, prefs] = await Promise.all([almacen.cargarUsuario(), almacen.cargarPrefs()]);
    emitir({ cargando: false, datos, prefs, persistente: almacen.persistente });
    if (datos) void pedirProteccion();
  } catch (e) {
    // Datos guardados ilegibles: no se pisan, se le avisa al usuario.
    emitir({ cargando: false, errorCarga: e instanceof Error ? e.message : String(e), persistente: almacen.persistente });
  }
  releerSiHuboAviso();
}

/** Pide que el navegador no borre los datos si falta espacio (DAT-3). */
export async function pedirProteccion(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    const ya = (await navigator.storage.persisted?.()) ?? false;
    const ok = ya || (await navigator.storage.persist());
    emitir({ almacenamientoProtegido: ok });
    return ok;
  } catch {
    emitir({ almacenamientoProtegido: false });
    return false;
  }
}

let relojIniciado = false;

function iniciarRelojDeFecha(): void {
  if (relojIniciado) return;
  relojIniciado = true;
  const revisar = () => {
    const hoy = fechaLocal();
    if (hoy !== estado.hoyReal) emitir({ hoyReal: hoy });
  };
  const temporizador = setInterval(revisar, 60_000) as unknown as { unref?: () => void };
  temporizador.unref?.(); // fuera del navegador (tests) no debe mantener vivo el proceso
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) revisar();
  });
}

// ---------- Varias pestañas ----------

// Cada pestaña guarda lo suyo en IndexedDB y avisa por un canal cuando terminó. Las otras vuelven a leer lo guardado
// (después de sus propias escrituras en curso) en lugar de seguir con datos viejos que pisarían lo de la primera.
const idPestania = Math.random().toString(36).slice(2);
let canal: BroadcastChannel | null = null;
/** Llegó un aviso de otra pestaña mientras esta cargaba: lo leído al cargar puede ser anterior a ese cambio. */
let avisoDuranteCarga = false;
/** Está leyendo lo guardado al salir del modo ejemplo: un aviso que llegue ahora también se guarda para después. */
let leyendoAlSalirDeEjemplo = false;

function abrirCanal(): void {
  if (typeof BroadcastChannel === 'undefined' || canal) return;
  canal = new BroadcastChannel('regu-guardado');
  (canal as { unref?: () => void }).unref?.(); // en Node (tests) no debe mantener vivo el proceso
  canal.onmessage = e => {
    if ((e.data as { de?: string } | null)?.de !== idPestania) void releerDeOtraPestania();
  };
}

function avisarAOtrasPestanias(): void {
  if (estado.modo === 'normal') canal?.postMessage({ de: idPestania });
}

/** Al terminar de cargar: si mientras tanto otra pestaña avisó que guardó, se vuelve a leer. */
function releerSiHuboAviso(): void {
  if (!avisoDuranteCarga) return;
  avisoDuranteCarga = false;
  void releerDeOtraPestania();
}

async function releerDeOtraPestania(): Promise<void> {
  if (estado.cargando || leyendoAlSalirDeEjemplo) {
    avisoDuranteCarga = true;
    return;
  }
  if (estado.modo !== 'normal' || estado.errorCarga) return;
  try {
    let cola: Promise<void>;
    let datos: DatosUsuario | null;
    let prefs: Preferencias;
    do {
      cola = colaGuardado;
      await cola;
      [datos, prefs] = await Promise.all([almacen.cargarUsuario(), almacen.cargarPrefs()]);
    } while (colaGuardado !== cola); // hubo un cambio propio mientras se leía: se vuelve a esperar
    if (estado.modo === 'normal') emitir({ datos, prefs, errorOtraPestania: undefined });
  } catch (e) {
    // Lo guardado no se toca y se sigue con lo que hay en pantalla, pero se avisa: si se edita sobre datos viejos, se
    // pisaría lo que guardó la otra pestaña.
    const motivo = e instanceof Error ? e.message : String(e);
    console.error('Regu: no se pudo leer lo que guardó otra pestaña:', motivo);
    if (estado.modo === 'normal') emitir({ errorOtraPestania: motivo });
  }
}

// ---------- Datos ----------

/**
 * Empieza la escritura en el momento (no detrás de la anterior): si la app se cierra o se recarga enseguida, la escritura
 * ya está en curso y termina igual. El orden lo garantiza IndexedDB (las escrituras sobre la misma tabla se aplican en el
 * orden en que se pidieron). La cola solo sirve para esperar el guardado y reportar errores en orden.
 */
function escribirYa(escribir: () => Promise<void>): Promise<void> {
  // El ejecutor de la promesa corre en el momento, y si `escribir` tira un error sincrónico la promesa queda rechazada
  const escritura = new Promise<void>(resolver => resolver(escribir()));
  escritura.catch(() => undefined); // el error se reporta en la cola, no como promesa sin atender
  return escritura;
}

function guardar(datos: DatosUsuario): void {
  const escritura = escribirYa(() => almacen.guardarUsuario(datos));
  colaGuardado = colaGuardado
    .then(() => escritura)
    .then(() => {
      if (estado.errorGuardado) emitir({ errorGuardado: undefined });
      avisarAOtrasPestanias();
    })
    .catch(e => emitir({ errorGuardado: e instanceof Error ? e.message : 'No se pudieron guardar los datos' }));
}

/** Aplica un cambio puro sobre los datos y lo guarda. Devuelve false si no cambió nada (o se rechazó). */
export function actualizar(cambio: (d: DatosUsuario) => DatosUsuario): boolean {
  if (!estado.datos) return false;
  const nuevos = cambio(estado.datos);
  if (nuevos === estado.datos) return false;
  emitir({ datos: nuevos });
  guardar(nuevos);
  return true;
}

/** Como actualizar, pero deja a mano «{texto} · Deshacer». */
export function actualizarConDeshacer(texto: string, cambio: (d: DatosUsuario) => DatosUsuario): boolean {
  const anterior = estado.datos;
  if (!anterior) return false;
  const despues = cambio(anterior);
  if (despues === anterior) return false;
  emitir({ datos: despues, deshacer: { texto, anterior, despues } });
  guardar(despues);
  return true;
}

export function deshacer(): void {
  if (estado.deshacer) reemplazarDatos(estado.deshacer.anterior);
}

export function cerrarDeshacer(): void {
  emitir({ deshacer: undefined });
}

export function reemplazarDatos(datos: DatosUsuario): void {
  emitir({ datos });
  guardar(datos);
}

export function crearPerfil(planId: string, calendarioId: string, anioIngreso: number): void {
  reemplazarDatos(usuarioVacio(planId, calendarioId, anioIngreso));
  void pedirProteccion();
}

export async function borrarTodo(): Promise<void> {
  await colaGuardado;
  await almacen.borrarUsuario();
  borrarBorrador(); // puede tener un contacto escrito
  borrarCuestionario();
  emitir({ datos: null, errorGuardado: undefined });
  avisarAOtrasPestanias();
}

// ---------- Preferencias ----------

/**
 * Registra que hoy (fecha real) se abrió la app con un perfil cargado. Primero guarda la visita anterior en memoria
 * (para el saludo de «volviste») y recién después la pisa con la de hoy. En el modo ejemplo no se registra nada.
 * La llama la app al abrirse y cuando cambia el día con la app abierta.
 */
export function registrarVisita(): void {
  if (estado.modo !== 'normal' || estado.cargando || estado.errorCarga || !estado.datos) return;
  const anterior = estado.prefs.ultimaVisita ?? null;
  if (anterior === estado.hoyReal) return;
  emitir({ visitaAnterior: anterior });
  guardarPrefs({ ultimaVisita: estado.hoyReal });
}

/** «Todavía no» sobre una nota: no se vuelve a preguntar por unos días. */
export function callarNota(clave: string, hoy: Fecha): void {
  guardarPrefs({ notasCalladas: callar(estado.prefs.notasCalladas, clave, hoy) });
}

/** Cierra un mensaje de Inicio: no vuelve a aparecer. */
export function descartarMensaje(id: string): void {
  const previos = (estado.prefs.mensajesDescartados ?? []).filter(x => x !== id);
  guardarPrefs({ mensajesDescartados: [...previos, id].slice(-MAX_DESCARTADOS) });
}

export function guardarPrefs(cambio: Partial<Preferencias>): void {
  const prefs = { ...estado.prefs, ...cambio };
  emitir({ prefs });
  // En la misma cola que los datos: se guardan en orden y esperarGuardado() las incluye.
  const escritura = escribirYa(() => almacen.guardarPrefs(prefs));
  colaGuardado = colaGuardado
    .then(() => escritura)
    .then(() => {
      if (estado.errorGuardado) emitir({ errorGuardado: undefined });
      avisarAOtrasPestanias();
    })
    .catch(e => emitir({ errorGuardado: e instanceof Error ? e.message : 'No se pudieron guardar las preferencias' }));
}

// ---------- Modo ejemplo ----------

export function entrarModoEjemplo(): void {
  almacen = new AlmacenMemoria(datosEjemplo());
  emitir({ modo: 'ejemplo', datos: datosEjemplo(), persistente: false });
}

export async function salirModoEjemplo(): Promise<void> {
  // Si la app se abrió directamente con ?ejemplo=1 nunca se abrió el almacén real: se abre ahora.
  almacenReal ??= await crearAlmacen();
  almacen = almacenReal;
  abrirCanal(); // si se abrió con ?ejemplo=1, recién ahora se suma al aviso entre pestañas
  // Sin ?ejemplo=1 en la URL, recargar no vuelve a entrar al modo ejemplo.
  if (typeof history !== 'undefined' && typeof location !== 'undefined' && location.search.includes('ejemplo')) {
    history.replaceState(null, '', location.pathname + location.hash);
  }
  leyendoAlSalirDeEjemplo = true;
  try {
    const [datos, prefs] = await Promise.all([almacen.cargarUsuario(), almacen.cargarPrefs()]);
    emitir({ modo: 'normal', datos, prefs, persistente: almacen.persistente });
  } catch (e) {
    emitir({ modo: 'normal', datos: null, persistente: almacen.persistente, errorCarga: e instanceof Error ? e.message : String(e) });
  } finally {
    leyendoAlSalirDeEjemplo = false;
  }
  releerSiHuboAviso();
}

// ---------- Actualización de la app (service worker) ----------

export function registrarActualizacion(aplicar: () => void): void {
  aplicarActualizacion = aplicar;
  emitir({ actualizacionDisponible: true });
}

export function aplicarActualizacionApp(): void {
  aplicarActualizacion?.();
}

export function descartarActualizacion(): void {
  emitir({ actualizacionDisponible: false });
}
