// De una página leída a una propuesta por materia, y de la propuesta confirmada a los datos del usuario.
// Solo con las acciones de siempre (src/datos/acciones.ts) y sin pisar nada: ante un choque, por defecto queda lo tuyo.

import type { Cursada, DatosUsuario, Evaluacion, IntentoFinal, Plan } from '../../motor/tipos.ts';
import { agregarCursada, agregarFinal, fijarAprobacion, guardarEvaluacion, idCursada, quitarFinal } from '../../datos/acciones.ts';
import { crearBackup, leerBackup, type ResultadoLectura } from '../../datos/backup.ts';
import { normalizar } from '../materias.ts';
import { leerCampus, type FilaDescartada, type FilaInfo, type ItemCampus } from './campus.ts';
import { leerCursando, leerExamenes, type FinalLeido } from './autogestion.ts';
import { aTexto, detectarPagina, MENSAJES_PAGINA, type TipoPagina } from './detectar.ts';
import { emparejarMateria, type Emparejamiento } from './materias.ts';

export type EvaluacionImportada = ItemCampus & { clave: string };
export type FinalImportado = FinalLeido & { clave: string };

export interface MateriaImportada {
  clave: string;
  /** Nombre como figura en la página. */
  nombre: string;
  /** La materia del plan que parece ser (la persona la puede cambiar). */
  sugerida: Emparejamiento;
  /** Ciclo de la cursada que se propone; null si la página no habla de una cursada (exámenes). */
  ciclo: number | null;
  evaluaciones: EvaluacionImportada[];
  finales: FinalImportado[];
  /** Solo información: el estado que calcula el campus y sus totales, y las notas de «Materias cursando». */
  estado: FilaInfo[];
  totales: FilaInfo[];
  notas: string[];
  ignorados: FilaDescartada[];
  noImportables: FilaDescartada[];
}

export interface Lectura {
  tipo: TipoPagina;
  /** Por qué no hay nada para importar (analíticas, inscripción, página desconocida). */
  mensaje: string | null;
  materias: MateriaImportada[];
  /** Filas que no se pueden importar y no son de ninguna materia de la lista. */
  noImportables: FilaDescartada[];
}

/** Los finales de autogestión: se dicen siempre así en pantalla. */
export const AVISO_FINALES = 'El resultado sale de la nota (aprobado desde 6) y queda a confirmar: autogestión no dice si fue un ausente, así que los ausentes no se importan.';

const opcionesDelPlan = (plan: Plan) => [...plan.materias, ...plan.electivas].map(m => ({ id: m.id, nombre: m.nombre }));

function nuevaMateria(clave: string, nombre: string, sugerida: Emparejamiento, ciclo: number | null): MateriaImportada {
  return { clave, nombre, sugerida, ciclo, evaluaciones: [], finales: [], estado: [], totales: [], notas: [], ignorados: [], noImportables: [] };
}

/** Lee lo que la persona subió o pegó. `cicloPorDefecto`: el año de hoy, para un curso del campus sin año en el nombre. */
export function leerPagina(entrada: string, plan: Plan, cicloPorDefecto: number): Lectura {
  const tipo = detectarPagina(entrada);
  const opciones = opcionesDelPlan(plan);
  if (tipo === 'campus') {
    const c = leerCampus(entrada);
    if (!c) return { tipo: 'desconocida', mensaje: MENSAJES_PAGINA.desconocida, materias: [], noImportables: [] };
    const m = nuevaMateria('campus', c.curso, emparejarMateria(c.curso, opciones), c.ciclo ?? cicloPorDefecto);
    m.evaluaciones = c.items.map((e, i) => ({ ...e, clave: `e${i}` }));
    Object.assign(m, { estado: c.estado, totales: c.totales, ignorados: c.ignorados, noImportables: c.noImportables });
    return { tipo, mensaje: null, materias: [m], noImportables: [] };
  }
  const texto = aTexto(entrada);
  if (tipo === 'examenes') {
    const r = leerExamenes(texto);
    const materias: MateriaImportada[] = [];
    r.finales.forEach((f, i) => {
      const sugerida = emparejarMateria(f.materia, opciones);
      const clave = sugerida.id ?? `?${normalizar(f.materia)}`;
      let m = materias.find(x => x.clave === clave);
      if (!m) materias.push((m = nuevaMateria(clave, f.materia, sugerida, null)));
      m.finales.push({ ...f, clave: `f${i}` });
    });
    return { tipo, mensaje: null, materias, noImportables: r.noImportables };
  }
  if (tipo === 'cursando') {
    const materias = leerCursando(texto).materias.map((c, i) => {
      const m = nuevaMateria(`c${i}`, c.materia, emparejarMateria(c.materia, opciones), c.ciclo);
      m.notas = c.notas;
      return m;
    });
    return { tipo, mensaje: null, materias, noImportables: [] };
  }
  return { tipo, mensaje: MENSAJES_PAGINA[tipo], materias: [], noImportables: [] };
}

// ---------- Confirmación ----------

export type Eleccion = 'mio' | 'importado';

export interface Decision {
  /** null: no se importa. */
  materiaId: string | null;
  /** Para una cursada nueva: sale del régimen del plan, sin confirmar. */
  cuatrimestre: Cursada['cuatrimestre'];
  /** Ante un choque, qué queda; por defecto lo tuyo. */
  elecciones: Record<string, Eleccion>;
  /** Evaluaciones nuevas que la persona sacó de la importación. */
  omitir?: string[];
}

export function cuatrimestreDelPlan(materiaId: string | null, plan: Plan): Cursada['cuatrimestre'] {
  const r = [...plan.materias, ...plan.electivas].find(m => m.id === materiaId)?.regimen;
  return r ?? '1C';
}

export function decisionInicial(m: MateriaImportada, plan: Plan): Decision {
  return { materiaId: m.sugerida.id, cuatrimestre: cuatrimestreDelPlan(m.sugerida.id, plan), elecciones: {} };
}

export type EstadoFila = 'nueva' | 'igual' | 'choque';

export interface Revision {
  cursada: { ciclo: number; cuatrimestre: Cursada['cuatrimestre']; existente: boolean } | null;
  evaluaciones: { item: EvaluacionImportada; estado: EstadoFila; mia?: Evaluacion }[];
  finales: { item: FinalImportado; estado: EstadoFila; mio?: IntentoFinal; aprobacion?: NonNullable<DatosUsuario['materias'][number]['aprobacion']> }[];
}

const mismoNombre = (a: string, b: string) => normalizar(a).replace(/\s+/g, ' ') === normalizar(b).replace(/\s+/g, ' ');

/** Compara lo importado con lo que ya tiene la persona en esa materia. */
export function revisarMateria(m: MateriaImportada, d: Decision, datos: DatosUsuario): Revision {
  const dm = d.materiaId ? datos.materias.find(x => x.materiaId === d.materiaId) : undefined;
  const existente = m.ciclo === null ? undefined : dm?.cursadas.findLast(c => c.ciclo === m.ciclo);
  const cursada = m.ciclo === null ? null : { ciclo: m.ciclo, cuatrimestre: existente?.cuatrimestre ?? d.cuatrimestre, existente: !!existente };
  const evaluaciones = m.evaluaciones.map(item => {
    const mia = existente?.evaluaciones?.find(e => mismoNombre(e.nombre, item.nombre));
    // A una de aprobado o desaprobado no se le puede poner un número: queda como está
    const estado: EstadoFila = !mia ? 'nueva' : mia.conceptual || mia.nota === item.nota ? 'igual' : 'choque';
    return { item, estado, ...(mia ? { mia } : {}) };
  });
  const finales = m.finales.map(item => {
    const mio = dm?.finales.find(f => f.fecha === item.fecha);
    const a = dm?.aprobacion;
    // Una aprobación ya cargada choca con un final aprobado, salvo que sea ese mismo final
    const aprobacion = item.resultado === 'aprobado' && a && !(a.forma === 'final' && a.fecha === item.fecha && a.nota === item.nota) ? a : undefined;
    const igual = mio && mio.resultado === item.resultado && mio.nota === item.nota;
    const estado: EstadoFila = mio ? (igual && !aprobacion ? 'igual' : 'choque') : aprobacion ? 'choque' : 'nueva';
    return { item, estado, ...(mio ? { mio } : {}), ...(aprobacion ? { aprobacion } : {}) };
  });
  return { cursada, evaluaciones, finales };
}

/** Aplica lo confirmado. No modifica `datos`: devuelve una copia (como todas las acciones). */
export function aplicarImportacion(datos: DatosUsuario, pares: { m: MateriaImportada; d: Decision }[], nuevoId: () => string): DatosUsuario {
  let r = datos;
  for (const { m, d } of pares) {
    const id = d.materiaId;
    if (!id) continue;
    const rev = revisarMateria(m, d, r);
    const usar = (clave: string) => d.elecciones[clave] === 'importado';

    if (rev.cursada) {
      const { ciclo, cuatrimestre } = rev.cursada;
      if (!rev.cursada.existente) r = agregarCursada(r, id, { ciclo, cuatrimestre, resultado: 'cursando' });
      const cursadaId = idCursada(ciclo, cuatrimestre);
      for (const e of rev.evaluaciones) {
        if (e.estado === 'igual' || (e.estado === 'choque' && !usar(e.item.clave)) || d.omitir?.includes(e.item.clave)) continue;
        const { nombre, tipo, nota, peso, fecha } = e.item;
        r = guardarEvaluacion(r, id, cursadaId, { id: e.mia?.id ?? nuevoId(), nombre: e.mia?.nombre ?? nombre, tipo, nota, ...(peso !== undefined ? { peso } : {}), ...(fecha ? { fecha } : {}) });
      }
    }
    for (const f of rev.finales) {
      if (f.estado === 'igual' || (f.estado === 'choque' && !usar(f.item.clave))) continue;
      if (f.aprobacion) r = fijarAprobacion(r, id, null);
      if (f.mio) {
        const indice = r.materias.find(x => x.materiaId === id)?.finales.findIndex(x => x.fecha === f.item.fecha) ?? -1;
        if (indice >= 0) r = quitarFinal(r, id, indice);
      }
      r = agregarFinal(r, id, { fecha: f.item.fecha, resultado: f.item.resultado, nota: f.item.nota });
    }
  }
  return r;
}

/** La misma validación que un backup, antes de guardar. */
export function validarImportacion(datos: DatosUsuario, plan: Plan): ResultadoLectura {
  return leerBackup(JSON.parse(JSON.stringify(crearBackup(datos))), plan);
}
