// Mensajes en la app: uno por vez, arriba en Inicio, según el momento del calendario y el uso.
//
// Son amigables y con humor, con voseo. El tono se adapta a la región de la facultad (la FRVM está en Villa María,
// Córdoba); si la región no se reconoce, se usa un rioplatense neutro. Cada mensaje tiene un id estable por ocurrencia
// (incluye el período o el año): descartado no vuelve, pero el del período o el año siguiente sí.

import type { ConsultaCalendario, DatosUsuario, Fecha, Plan, Resumen } from '../motor/index.ts';
import type { ArchivoOferta } from '../datos/oferta.ts';
import { sumarDias } from '../motor/fechas.ts';
import { construirAgenda } from './agenda.ts';
import { cursadasPorCerrar } from './cierres.ts';
import { diasEntre, fechaLista } from './formato.ts';
import { listarItems } from './materias.ts';
import { mensajeOferta, ofertaProximoCuatrimestre } from './oferta.ts';

export type Region = 'cordoba' | 'rioplatense';

export type DestinoMensaje = 'finales' | 'habilitadas' | 'plan' | 'cargar' | 'progreso';

export interface Mensaje {
  /** Estable por ocurrencia: «insc-final-2026-07-a», «balance-2026», «volviste-2026-09-30». */
  id: string;
  titulo: string;
  texto: string;
  accion?: { texto: string; destino: DestinoMensaje };
}

export interface EntradaMensajes {
  cal: ConsultaCalendario;
  resumen: Resumen;
  datos: DatosUsuario;
  /** Fecha efectiva (puede estar simulada): manda para el calendario. */
  hoy: Fecha;
  /** Fecha real, para medir cuánto hace que no se abre la app. Por defecto, `hoy`. */
  hoyReal?: Fecha;
  /** Día de la visita anterior (antes de registrar la de hoy). Sin valor: es la primera. */
  visitaAnterior?: Fecha | null;
  descartados?: readonly string[];
  /** Avisos que otra parte de Inicio ya muestra («Lo próximo»): no se repiten. Prefijos de id: 'insc-final', 'insc-cursado'. */
  yaEnPantalla?: readonly string[];
  region?: Region;
  /**
   * Oferta de otras carreras y plan propio: si vienen los dos, se suma un mensaje que resume qué podrías adelantar el
   * próximo cuatrimestre con otra carrera (S6). Los avisos con la app cerrada no los pasan: ahí no cambia nada.
   */
  oferta?: ArchivoOferta | null;
  plan?: Plan;
}

/** Días sin abrir la app a partir de los cuales se saluda la vuelta. */
export const DIAS_AUSENCIA = 14;
/** Días que dura el mensaje de arranque de cuatrimestre. */
const DIAS_ARRANQUE = 14;
/** Días antes del fin del cuatrimestre en que se pregunta cómo va la cursada. */
const DIAS_FIN = 14;

const CORDOBA = /villa mar[ií]a|c[oó]rdoba|san francisco|r[ií]o cuarto/i;

/** Región del lenguaje según el nombre de la facultad. Por defecto, rioplatense neutro. */
export function regionDe(facultad: string | undefined | null): Region {
  return facultad && CORDOBA.test(facultad) ? 'cordoba' : 'rioplatense';
}

const materias = (n: number) => `${n} ${n === 1 ? 'materia' : 'materias'}`;
const nombreCuatri = (id: string) => (id.toLowerCase().endsWith('1c') ? '1.er' : '2.º');

type Textos = Pick<Mensaje, 'titulo' | 'texto'>;
const porRegion = (region: Region, cordoba: Textos, neutro: Textos): Textos => (region === 'cordoba' ? cordoba : neutro);

/** Todos los mensajes que corresponden hoy, del más urgente al menos (sin filtrar los descartados). */
export function mensajesDeHoy(e: EntradaMensajes): Mensaje[] {
  const region = e.region ?? 'rioplatense';
  const { hoy } = e;
  const out: Mensaje[] = [];
  const agenda = construirAgenda(e.cal, sumarDias(hoy, -40), sumarDias(hoy, 40));

  // Volver después de un tiempo (con la fecha real: una fecha simulada no es una ausencia)
  const real = e.hoyReal ?? hoy;
  if (e.visitaAnterior && e.visitaAnterior < real) {
    const dias = diasEntre(e.visitaAnterior, real);
    if (dias >= DIAS_AUSENCIA) {
      out.push({
        id: `volviste-${e.visitaAnterior}`,
        ...porRegion(region,
          { titulo: '¡Volviste! Ya te hacíamos en las sierras', texto: `Pasaron ${dias} días. Fijate si hay alguna nota para cargar, que acá no se pierde nada.` },
          { titulo: '¡Volviste! Te extrañábamos', texto: `Pasaron ${dias} días. Fijate si hay alguna nota para cargar, que acá no se pierde nada.` }),
        accion: { texto: 'Cargar notas', destino: 'cargar' },
      });
    }
  }

  // Inscripción a finales abierta
  for (const p of e.resumen.calendario.inscripcionesFinalAbiertas) {
    const moviles = p.tipo === 'mesas-moviles';
    const cuantas = e.resumen.materias.filter(m => m.rendir.puede).length;
    const tenes = cuantas ? `Tenés ${materias(cuantas)} para rendir. ` : '';
    const cierre = fechaLista(p.cierre, hoy);
    out.push({
      id: `insc-final-${p.id}`,
      ...porRegion(region,
        { titulo: `¡Se abrió la inscripción a ${moviles ? 'mesas móviles' : 'finales'}!`, texto: `${tenes}Anotate antes del ${cierre}, que después no hay cuarteto que te salve.` },
        { titulo: `Se abrió la inscripción a ${moviles ? 'mesas móviles' : 'finales'}`, texto: `${tenes}Anotate antes del ${cierre}, que después no hay vuelta atrás.` }),
      accion: { texto: 'Ver finales', destino: 'finales' },
    });
  }

  // Inscripción a cursado abierta
  for (const i of agenda) {
    if (i.tipo !== 'inscripcion-cursado' || i.desde > hoy || i.hasta < hoy || !i.origenId) continue;
    const estimada = i.estimado ? ' (fecha estimada)' : '';
    const hasta = fechaLista(i.hasta, hoy);
    out.push({
      id: `insc-cursado-${i.origenId}`,
      ...porRegion(region,
        { titulo: `Inscripción a cursado del ${nombreCuatri(i.origenId)} cuatri`, texto: `Hasta el ${hasta}${estimada}. Anotate de una, que los cupos vuelan más rápido que un fernet en un asado.` },
        { titulo: `Inscripción a cursado del ${nombreCuatri(i.origenId)} cuatri`, texto: `Hasta el ${hasta}${estimada}. Anotate de una, que los cupos vuelan.` }),
      accion: { texto: 'Ver cuáles', destino: 'habilitadas' },
    });
  }

  // Fin de cuatrimestre: «¿cómo va la cursada?», antes de que Inicio pregunte «¿Cómo te fue?» en cada tarjeta
  const cursa = e.resumen.materias.some(m => m.estado.estado === 'cursando');
  const porCerrar = cursadasPorCerrar(e.datos, e.cal, hoy).length > 0;
  for (const i of agenda) {
    if (i.tipo !== 'cursado' || !i.origenId || !cursa || porCerrar) continue;
    const faltan = diasEntre(hoy, i.hasta);
    if (faltan < 1 || faltan > DIAS_FIN) continue;
    const cuando = faltan === 1 ? 'Mañana termina' : `En ${faltan} días termina`;
    out.push({
      id: `fin-cuatri-${i.origenId}`,
      ...porRegion(region,
        { titulo: '¿Cómo va la cursada?', texto: `${cuando} el cuatri. Cargá las notas que tengas y metele, que ya es la última curva.` },
        { titulo: '¿Cómo va la cursada?', texto: `${cuando} el cuatri. Cargá las notas que tengas y metele, que ya casi está.` }),
      accion: { texto: 'Cargar notas', destino: 'cargar' },
    });
  }

  // Arranque de cuatrimestre
  for (const i of agenda) {
    if (i.tipo !== 'cursado' || !i.origenId || i.desde > hoy || diasEntre(i.desde, hoy) >= DIAS_ARRANQUE) continue;
    const cual = nombreCuatri(i.origenId);
    out.push({
      id: `arranque-${i.origenId}`,
      ...porRegion(region,
        { titulo: `¡Arrancó el ${cual} cuatrimestre!`, texto: 'Marcá qué estás cursando y cargá las notas a medida que salgan. ¡Dale que va!' },
        { titulo: `¡Arrancó el ${cual} cuatrimestre!`, texto: 'Marcá qué estás cursando y cargá las notas a medida que salgan. ¡A meterle!' }),
      accion: { texto: 'Ir al plan', destino: 'plan' },
    });
  }

  // Fin de año: balance en diciembre
  if (hoy.slice(5, 7) === '12') {
    const anio = hoy.slice(0, 4);
    const aprobadas = e.datos.materias.filter(m => {
      const f = m.aprobacion?.fecha;
      return f !== undefined && f.startsWith(anio) && f <= hoy;
    }).length;
    const balance = aprobadas
      ? porRegion(region,
        { titulo: `¡Se termina el ${anio}!`, texto: `Este año aprobaste ${materias(aprobadas)}. Ahora sí, a las sierras: te lo ganaste.` },
        { titulo: `¡Se termina el ${anio}!`, texto: `Este año aprobaste ${materias(aprobadas)}. Ahora a descansar: te lo ganaste.` })
      : porRegion(region,
        { titulo: `¡Se termina el ${anio}!`, texto: 'Fue un año de remarla. Descansá un toque, que el que viene lo arrancamos con todo.' },
        { titulo: `¡Se termina el ${anio}!`, texto: 'Fue un año de remarla. Descansá, que el que viene lo arrancamos con todo.' });
    out.push({ id: `balance-${anio}`, ...balance, accion: { texto: 'Ver progreso', destino: 'progreso' } });
  }

  // Cursar con otra carrera el próximo cuatrimestre: uno solo que resume, el último en prioridad
  if (e.oferta && e.plan) {
    const m = mensajeOferta(ofertaProximoCuatrimestre({ items: listarItems(e.resumen, e.plan), cal: e.cal, hoy, oferta: e.oferta }));
    if (m) out.push(m);
  }

  return out;
}

/** El mensaje para mostrar ahora (uno solo), o null. Los descartados no vuelven. */
export function mensajeDelDia(e: EntradaMensajes): Mensaje | null {
  const descartados = new Set(e.descartados ?? []);
  const repetido = (id: string) => (e.yaEnPantalla ?? []).some(p => id.startsWith(`${p}-`));
  return mensajesDeHoy(e).find(m => !descartados.has(m.id) && !repetido(m.id)) ?? null;
}
