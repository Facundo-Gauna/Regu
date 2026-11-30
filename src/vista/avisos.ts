// Avisos con la app cerrada (notificaciones locales, sin servidor). Los dispara el service worker cuando el navegador lo
// despierta (Periodic Background Sync: solo Chromium con la app instalada). Se calculan con los datos del dispositivo y
// nada sale del celu.
//
// El aviso es el mismo mensaje del día de Inicio (src/vista/mensajes.ts): los cerrados en Inicio no se notifican, y el
// último aviso mostrado no se repite. Se usa la fecha real (la simulada de Ajustes es para explorar, no para avisar).

import type { Preferencias } from '../datos/almacen.ts';
import { aplicarCalendarioUsuario, ConsultaCalendario, evaluar, type Calendario, type DatosUsuario, type Fecha, type Plan } from '../motor/index.ts';
import { diasEntre } from './formato.ts';
import { mensajeDelDia, regionDe, type DestinoMensaje, type Mensaje, type Region } from './mensajes.ts';
import { enlaces } from './rutas.ts';

/** Etiqueta del registro de Periodic Background Sync. */
export const ETIQUETA_AVISOS = 'regu-avisos';
/** Intervalo mínimo pedido al navegador entre despertares (él decide el real; suele ser mayor). */
export const INTERVALO_AVISOS_MS = 12 * 60 * 60 * 1000;

export interface Aviso {
  /** El id del mensaje: también es la etiqueta de la notificación (una nueva reemplaza a la del mismo id). */
  id: string;
  titulo: string;
  texto: string;
  /** Ruta con hash a la que lleva tocar la notificación. */
  ruta: string;
}

export interface EntradaAviso {
  plan: Plan;
  calendario: Calendario;
  /** null: no hay perfil guardado. */
  datos: DatosUsuario | null;
  prefs: Preferencias;
  /** Fecha real de hoy. */
  hoy: Fecha;
  /** Ids de los avisos ya mostrados (los últimos 30): ninguno se repite. */
  notificados?: readonly string[];
  /** Modo ejemplo: nunca avisa. */
  ejemplo?: boolean;
}

const RUTAS: Record<DestinoMensaje, () => string> = {
  finales: () => enlaces.finales(),
  habilitadas: () => enlaces.materias('habilitadas'),
  plan: () => enlaces.plan(),
  cargar: () => enlaces.cargar(),
  progreso: () => enlaces.progreso(),
};

/** «¡Volviste!» no tiene sentido en una notificación: la persona todavía no volvió. */
function textoAusencia(region: Region, desde: Fecha, hoy: Fecha): Pick<Aviso, 'titulo' | 'texto'> {
  const dias = diasEntre(desde, hoy);
  return region === 'cordoba'
    ? { titulo: '¿Dónde andás? Ya te hacíamos en las sierras', texto: `Hace ${dias} días que no pasás por Regu. Si salió alguna nota, cargala, que acá no se pierde nada.` }
    : { titulo: '¿Todo bien? Hace rato que no pasás', texto: `Hace ${dias} días que no pasás por Regu. Si salió alguna nota, cargala, que acá no se pierde nada.` };
}

/** El aviso para mostrar ahora, o null (apagados, modo ejemplo, sin datos, sin mensaje o ya avisado). */
export function avisoDelDia(e: EntradaAviso): Aviso | null {
  if (e.ejemplo || e.prefs.avisosActivos !== true || !e.datos) return null;
  const cal = new ConsultaCalendario(aplicarCalendarioUsuario(e.calendario, e.datos.calendario));
  const region = regionDe(e.plan.institucion.facultad);
  const visitaAnterior = e.prefs.ultimaVisita ?? null;
  const m: Mensaje | null = mensajeDelDia({
    cal,
    resumen: evaluar(e.plan, e.calendario, e.datos, e.hoy),
    datos: e.datos,
    hoy: e.hoy,
    hoyReal: e.hoy,
    visitaAnterior,
    descartados: e.prefs.mensajesDescartados,
    region,
  });
  if (!m || e.notificados?.includes(m.id)) return null;
  const textos = m.id.startsWith('volviste-') && visitaAnterior ? textoAusencia(region, visitaAnterior, e.hoy) : m;
  return { id: m.id, titulo: textos.titulo, texto: textos.texto, ruta: m.accion ? RUTAS[m.accion.destino]() : enlaces.inicio() };
}
