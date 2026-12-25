// Cambios sobre los datos del usuario. Son funciones puras: reciben los datos y devuelven una copia modificada.
// La interfaz las usa a través del store y así se pueden testear sin navegador.

import type {
  Aprobacion, CicloLectivo, Cursada, DatosMateriaUsuario, DatosUsuario, EleccionElectiva, EstadoRequisitoUsuario, IntentoFinal,
  CuatrimestreCalendario, PeriodoExamen, Id, Evaluacion, Umbrales, EstructuraCursada, CriterioAprobacion, CondicionNotas, SistemaNotas, ReglaCursada, FranjaHoraria, ResultadoConceptual,
} from '../motor/tipos.ts';
import { ordenarFranjas } from '../vista/horarios.ts';
import { aplicarSistema } from '../vista/sistemas.ts';
import { estructuraDeCatedra } from '../vista/estructura.ts';
import { crearBackup, leerBackup } from './backup.ts';
import { errorDeCursada } from '../vista/opciones.ts';

const ORDEN_CUATRIMESTRE = { '1C': 0, anual: 1, '2C': 2 } as const;

const erroresDeLectura = (d: DatosUsuario): string[] => {
  const r = leerBackup(crearBackup(d));
  return r.ok ? [] : r.errores;
};

/**
 * El cambio, o los datos sin tocar si después no se podrían leer. La validez la decide el mismo lector que carga lo
 * guardado, así escribir y leer no se pueden separar.
 */
function legible(antes: DatosUsuario, despues: DatosUsuario): DatosUsuario {
  const errores = erroresDeLectura(despues);
  if (!errores.length) return despues;
  const previos = new Set(erroresDeLectura(antes));
  return errores.every(e => previos.has(e)) ? despues : antes;
}

function editarMateria(datos: DatosUsuario, materiaId: Id, cambio: (m: DatosMateriaUsuario) => void): DatosUsuario {
  const copia = structuredClone(datos);
  let m = copia.materias.find(x => x.materiaId === materiaId);
  if (!m) {
    m = { materiaId, cursadas: [], finales: [] };
    copia.materias.push(m);
  }
  cambio(m);
  // Una materia sin ningún dato no se guarda.
  if (!m.cursadas.length && !m.finales.length && !m.aprobacion && !m.correccion) {
    copia.materias = copia.materias.filter(x => x !== m);
  }
  return legible(datos, copia);
}

export function idCursada(ciclo: number, cuatrimestre: Cursada['cuatrimestre']): string {
  return `${ciclo}-${cuatrimestre}`;
}

/** Agrega una cursada; si ya hay una del mismo ciclo y cuatrimestre, la reemplaza. */
export function agregarCursada(datos: DatosUsuario, materiaId: Id, cursada: Omit<Cursada, 'id'>): DatosUsuario {
  return editarMateria(datos, materiaId, m => {
    const id = idCursada(cursada.ciclo, cursada.cuatrimestre);
    // Al volver a guardar la cursada (por ejemplo, al declarar el resultado) se conservan sus notas y umbrales
    const previa = m.cursadas.find(c => c.id === id);
    m.cursadas = m.cursadas.filter(c => c.id !== id);
    m.cursadas.push({
      ...cursada,
      id,
      ...(cursada.evaluaciones === undefined && previa?.evaluaciones ? { evaluaciones: previa.evaluaciones } : {}),
      ...(cursada.umbrales === undefined && previa?.umbrales ? { umbrales: previa.umbrales } : {}),
      ...(cursada.estructura === undefined && previa?.estructura ? { estructura: previa.estructura } : {}),
      ...(cursada.criterio === undefined && previa?.criterio ? { criterio: previa.criterio } : {}),
      ...(cursada.horarios === undefined && previa?.horarios ? { horarios: previa.horarios } : {}),
    });
    m.cursadas.sort((a, b) => a.ciclo - b.ciclo || ORDEN_CUATRIMESTRE[a.cuatrimestre] - ORDEN_CUATRIMESTRE[b.cuatrimestre]);
  });
}

const sinDatos = (c: Cursada) => c.resultado === 'cursando' && !c.evaluaciones?.length && !c.estructura && !c.criterio && !c.umbrales && !c.horarios?.length;
const enDestino = (cursadas: Cursada[], c: Cursada, cuatrimestre: Cursada['cuatrimestre']) => cursadas.find(x => x !== c && x.id === idCursada(c.ciclo, cuatrimestre));

/** true si hay otra cursada en el período correcto y las dos tienen datos: ahí tiene que elegir la persona. */
export function correccionBloqueada(cursadas: Cursada[], cursadaId: string, cuatrimestre: Cursada['cuatrimestre']): boolean {
  const c = cursadas.find(x => x.id === cursadaId);
  const otra = c && enDestino(cursadas, c, cuatrimestre);
  return !!c && !!otra && !sinDatos(c) && !sinDatos(otra);
}

/** Mueve una cursada al período correcto sin perder nada. De dos repetidas, descarta la que esté vacía. */
export function corregirPeriodo(datos: DatosUsuario, materiaId: Id, cursadaId: string, cuatrimestre: Cursada['cuatrimestre']): DatosUsuario {
  return editarMateria(datos, materiaId, m => {
    const c = m.cursadas.find(x => x.id === cursadaId);
    if (!c) return;
    if (correccionBloqueada(m.cursadas, cursadaId, cuatrimestre)) return;
    const otra = enDestino(m.cursadas, c, cuatrimestre);
    if (otra && sinDatos(c)) {
      m.cursadas = m.cursadas.filter(x => x !== c);
      return;
    }
    if (otra) m.cursadas = m.cursadas.filter(x => x !== otra);
    c.id = idCursada(c.ciclo, cuatrimestre);
    c.cuatrimestre = cuatrimestre;
  });
}

export function quitarCursada(datos: DatosUsuario, materiaId: Id, cursadaId: string): DatosUsuario {
  return editarMateria(datos, materiaId, m => {
    m.cursadas = m.cursadas.filter(c => c.id !== cursadaId);
  });
}

export function agregarFinal(datos: DatosUsuario, materiaId: Id, intento: IntentoFinal): DatosUsuario {
  return editarMateria(datos, materiaId, m => {
    m.finales.push(intento);
    m.finales.sort((a, b) => a.fecha.localeCompare(b.fecha));
  });
}

export function quitarFinal(datos: DatosUsuario, materiaId: Id, indice: number): DatosUsuario {
  return editarMateria(datos, materiaId, m => {
    m.finales = m.finales.filter((_, i) => i !== indice);
  });
}

export function fijarAprobacion(datos: DatosUsuario, materiaId: Id, aprobacion: Aprobacion | null): DatosUsuario {
  return editarMateria(datos, materiaId, m => {
    if (aprobacion) m.aprobacion = aprobacion;
    else delete m.aprobacion;
  });
}

export function fijarCorreccion(datos: DatosUsuario, materiaId: Id, correccion: DatosMateriaUsuario['correccion'] | null): DatosUsuario {
  return editarMateria(datos, materiaId, m => {
    if (correccion) m.correccion = correccion;
    else delete m.correccion;
  });
}

export function borrarMateria(datos: DatosUsuario, materiaId: Id): DatosUsuario {
  return { ...structuredClone(datos), materias: datos.materias.filter(m => m.materiaId !== materiaId).map(m => structuredClone(m)) };
}

// ---------- Electivas, requisitos, perfil ----------

export function elegirElectiva(datos: DatosUsuario, eleccion: EleccionElectiva): DatosUsuario {
  const copia = structuredClone(datos);
  copia.electivasElegidas = [...copia.electivasElegidas.filter(e => e.electivaId !== eleccion.electivaId), eleccion];
  return copia;
}

export function quitarElectiva(datos: DatosUsuario, electivaId: Id): DatosUsuario {
  const copia = structuredClone(datos);
  copia.electivasElegidas = copia.electivasElegidas.filter(e => e.electivaId !== electivaId);
  return copia;
}

export function fijarHorasPaquete(datos: DatosUsuario, paqueteId: Id, horas: number | null): DatosUsuario {
  const copia = structuredClone(datos);
  const horasPaquetes = { ...(copia.horasPaquetes ?? {}) };
  if (horas === null) delete horasPaquetes[paqueteId];
  else horasPaquetes[paqueteId] = horas;
  if (Object.keys(horasPaquetes).length) copia.horasPaquetes = horasPaquetes;
  else delete copia.horasPaquetes;
  return copia;
}

export function fijarRequisito(datos: DatosUsuario, requisito: EstadoRequisitoUsuario): DatosUsuario {
  const copia = structuredClone(datos);
  copia.requisitos = [...copia.requisitos.filter(r => r.requisitoId !== requisito.requisitoId), requisito];
  return copia;
}

export function fijarAnioIngreso(datos: DatosUsuario, anioIngreso: number): DatosUsuario {
  const copia = structuredClone(datos);
  copia.perfil.anioIngreso = anioIngreso;
  return copia;
}

// ---------- Calendario del usuario ----------

function editarCalendario<K extends 'ciclosLectivos' | 'cuatrimestres' | 'periodosExamen'>(
  datos: DatosUsuario,
  clave: K,
  cambio: (lista: NonNullable<NonNullable<DatosUsuario['calendario']>[K]>) => NonNullable<NonNullable<DatosUsuario['calendario']>[K]>,
): DatosUsuario {
  const copia = structuredClone(datos);
  const cal = copia.calendario ?? {};
  const lista = cambio((cal[clave] ?? []) as NonNullable<NonNullable<DatosUsuario['calendario']>[K]>);
  if (lista.length) cal[clave] = lista;
  else delete cal[clave];
  if (Object.keys(cal).length) copia.calendario = cal;
  else delete copia.calendario;
  return copia;
}

export function guardarCuatrimestre(datos: DatosUsuario, q: CuatrimestreCalendario): DatosUsuario {
  return editarCalendario(datos, 'cuatrimestres', l => [...l.filter(x => x.id !== q.id), q]);
}
export function quitarCuatrimestre(datos: DatosUsuario, id: string): DatosUsuario {
  return editarCalendario(datos, 'cuatrimestres', l => l.filter(x => x.id !== id));
}
export function guardarPeriodoExamen(datos: DatosUsuario, p: PeriodoExamen): DatosUsuario {
  return editarCalendario(datos, 'periodosExamen', l => [...l.filter(x => x.id !== p.id), p]);
}
export function quitarPeriodoExamen(datos: DatosUsuario, id: string): DatosUsuario {
  return editarCalendario(datos, 'periodosExamen', l => l.filter(x => x.id !== id));
}
export function guardarCiclo(datos: DatosUsuario, c: CicloLectivo): DatosUsuario {
  return editarCalendario(datos, 'ciclosLectivos', l => [...l.filter(x => x.id !== c.id), c]);
}
export function quitarCiclo(datos: DatosUsuario, id: number): DatosUsuario {
  return editarCalendario(datos, 'ciclosLectivos', l => l.filter(x => x.id !== id));
}

export interface ResultadoDeclarado {
  resultado: 'aprobada-directa' | 'regular' | 'libre';
  /** Fecha del resultado: ver `fechaDeCierre` (hoy, con tope en el fin del cuatrimestre). */
  fecha: string;
  /** Nota de la promoción, si la sabe. */
  nota?: number | null;
  registradaEnMesa?: boolean;
}

/**
 * El usuario cuenta cómo le fue en la cursada que tenía en curso (promoción, regular o libre).
 * Cierra la última cursada "cursando" con la fecha dada; con promoción y nota, además registra la aprobación.
 * Si no hay una cursada en curso, devuelve los datos sin cambios.
 */
export function declararResultado(datos: DatosUsuario, materiaId: Id, r: ResultadoDeclarado): DatosUsuario {
  const actual = datos.materias.find(m => m.materiaId === materiaId)?.cursadas.findLast(c => c.resultado === 'cursando');
  if (!actual) return datos;
  let nuevo = agregarCursada(datos, materiaId, { ciclo: actual.ciclo, cuatrimestre: actual.cuatrimestre, resultado: r.resultado, fechaResultado: r.fecha });
  if (r.resultado === 'aprobada-directa' && r.nota != null) {
    nuevo = fijarAprobacion(nuevo, materiaId, { forma: 'directa', nota: r.nota, fecha: r.fecha, registradaEnMesa: r.registradaEnMesa ?? false });
  }
  return nuevo;
}

/** «Todavía no sé cómo me fue»: la cursada sigue en curso, pero no se vuelve a preguntar arriba de todo. null la saca de la espera. */
export function marcarEnEspera(datos: DatosUsuario, materiaId: Id, cursadaId: string, fecha: string | null): DatosUsuario {
  return editarCursada(datos, materiaId, cursadaId, c => {
    if (c.resultado !== 'cursando') return;
    if (fecha) c.enEspera = fecha;
    else delete c.enEspera;
  });
}

// ---------- Los cuatro estados ----------

type Periodo = { ciclo: number; cuatrimestre: Cursada['cuatrimestre'] };

/**
 * Lo que la persona elige para una materia: cuatro opciones. Regular y libre implican que la cursó; aprobada pregunta
 * cómo (promoción o final). El modelo guardado no cambia: se traduce a cursadas, finales y aprobación.
 */
export type EstadoElegido =
  | ({ estado: 'cursando' } & Periodo)
  | ({ estado: 'regular' | 'libre'; /** Cierre de la cursada. */ fecha: string; /** Regular con la práctica promocionada (final solo teórico). */ practica?: boolean } & Periodo)
  | ({
      estado: 'aprobada';
      forma: 'directa' | 'final' | 'equivalencia';
      nota: number | null;
      /** Fecha de la promoción, del final o de la equivalencia. */
      fecha: string;
      /** Promoción que todavía hay que pasar al acta inscribiéndose a una mesa. */
      faltaActa?: boolean;
      /** Cierre de la cursada regular, si se aprobó por final y no había cursada cargada. */
      cierre?: string;
    } & Partial<Periodo>);

/**
 * Fija el estado de una materia con una de las cuatro opciones. Reemplaza lo que lo contradiga (una aprobación vieja,
 * un final aprobado) y cierra la cursada que estaba en curso, conservando sus notas.
 */
export function fijarEstado(datos: DatosUsuario, materiaId: Id, e: EstadoElegido): DatosUsuario {
  // Lo que haría que el estado calculado no sea el elegido
  let d = editarMateria(datos, materiaId, m => {
    delete m.aprobacion;
    m.finales = m.finales.filter(f => f.resultado !== 'aprobado');
  });
  const abierta = d.materias.find(m => m.materiaId === materiaId)?.cursadas.findLast(c => c.resultado === 'cursando');
  const cerrar = (resultado: Cursada['resultado'], fecha: string, periodo?: Partial<Periodo>) => {
    const p = abierta ?? (periodo?.ciclo !== undefined && periodo.cuatrimestre ? { ciclo: periodo.ciclo, cuatrimestre: periodo.cuatrimestre } : null);
    if (p) d = agregarCursada(d, materiaId, { ciclo: p.ciclo, cuatrimestre: p.cuatrimestre, resultado, fechaResultado: fecha });
  };

  switch (e.estado) {
    case 'cursando':
      return agregarCursada(d, materiaId, { ciclo: e.ciclo, cuatrimestre: e.cuatrimestre, resultado: 'cursando' });
    case 'regular':
    case 'libre':
      cerrar(e.estado === 'regular' && e.practica ? 'promocion-practica' : e.estado, e.fecha, e);
      return d;
    case 'aprobada':
      if (e.forma === 'directa') {
        cerrar('aprobada-directa', e.fecha, e);
        return fijarAprobacion(d, materiaId, { forma: 'directa', nota: e.nota, fecha: e.fecha, registradaEnMesa: !e.faltaActa });
      }
      if (e.forma === 'final') {
        cerrar('regular', e.cierre && e.cierre <= e.fecha ? e.cierre : e.fecha, e);
        return agregarFinal(d, materiaId, { fecha: e.fecha, resultado: 'aprobado', ...(e.nota != null ? { nota: e.nota } : {}) });
      }
      // Equivalencia: una cursada abierta sin datos ya no tiene sentido
      if (abierta && sinDatos(abierta)) d = quitarCursada(d, materiaId, abierta.id);
      return fijarAprobacion(d, materiaId, { forma: 'equivalencia', nota: e.nota, fecha: e.fecha });
  }
}

// ---------- Notas de la cursada ----------

function editarCursada(datos: DatosUsuario, materiaId: Id, cursadaId: string, cambio: (c: Cursada) => void): DatosUsuario {
  const copia = structuredClone(datos);
  const c = copia.materias.find(m => m.materiaId === materiaId)?.cursadas.find(x => x.id === cursadaId);
  if (!c) return datos;
  cambio(c);
  // Una combinación inválida no se guarda: después no se podría leer nada de lo guardado
  return errorDeCursada(c) ? datos : legible(datos, copia);
}

/** Reemplaza el horario semanal de la cursada (ordenado por día y hora). Con una lista vacía lo saca. Validar antes con `validarFranja`. */
export function fijarHorarios(datos: DatosUsuario, materiaId: Id, cursadaId: string, horarios: FranjaHoraria[]): DatosUsuario {
  return editarCursada(datos, materiaId, cursadaId, c => {
    if (horarios.length) c.horarios = ordenarFranjas(horarios).map(f => ({ dia: f.dia, inicio: f.inicio, fin: f.fin }));
    else delete c.horarios;
  });
}

/**
 * Agrega una evaluación a la cursada; si ya hay una con el mismo id, la reemplaza (editar). Las opciones que no vienen
 * (aprobado/desaprobado, mínimo, opcional) se conservan: para sacar el resultado, `cargarResultado`.
 */
export function guardarEvaluacion(datos: DatosUsuario, materiaId: Id, cursadaId: string, evaluacion: Evaluacion): DatosUsuario {
  return editarCursada(datos, materiaId, cursadaId, c => {
    const lista = [...(c.evaluaciones ?? [])];
    const i = lista.findIndex(e => e.id === evaluacion.id);
    if (i >= 0) lista[i] = { ...opcionesDe(lista[i]!), ...evaluacion };
    else lista.push(evaluacion);
    c.evaluaciones = lista;
  });
}

function opcionesDe({ conceptual, resultado, minimo, frena, opcional }: Evaluacion): Partial<Evaluacion> {
  return JSON.parse(JSON.stringify({ conceptual, resultado, minimo, frena, opcional })) as Partial<Evaluacion>;
}

/** Aprobado o desaprobado de una evaluación conceptual; con null queda sin cargar. En una con nota no hace nada. */
export function cargarResultado(datos: DatosUsuario, materiaId: Id, cursadaId: string, evaluacionId: Id, resultado: ResultadoConceptual | null): DatosUsuario {
  const conceptual = datos.materias.find(m => m.materiaId === materiaId)?.cursadas.find(x => x.id === cursadaId)?.evaluaciones?.some(e => e.id === evaluacionId && e.conceptual);
  if (!conceptual) return datos;
  return editarCursada(datos, materiaId, cursadaId, c => {
    const e = c.evaluaciones!.find(x => x.id === evaluacionId)!;
    if (resultado) e.resultado = resultado;
    else delete e.resultado;
  });
}

export function quitarEvaluacion(datos: DatosUsuario, materiaId: Id, cursadaId: string, evaluacionId: Id): DatosUsuario {
  return editarCursada(datos, materiaId, cursadaId, c => {
    const lista = (c.evaluaciones ?? []).filter(e => e.id !== evaluacionId);
    // Un recuperatorio que reemplazaba a la evaluación borrada queda como una evaluación común
    for (const e of lista) if (e.reemplazaA === evaluacionId) delete e.reemplazaA;
    if (lista.length) c.evaluaciones = lista;
    else delete c.evaluaciones;
  });
}

/** Guarda de una vez la estructura y sus evaluaciones. Con null se quita la estructura; las notas quedan. */
export function guardarEstructura(datos: DatosUsuario, materiaId: Id, cursadaId: string, estructura: EstructuraCursada | null, evaluaciones: Evaluacion[]): DatosUsuario {
  return editarCursada(datos, materiaId, cursadaId, c => {
    if (estructura) c.estructura = estructura;
    else delete c.estructura;
    const lista = evaluaciones.map(e => {
      const copia = { ...e };
      if (!estructura) {
        delete copia.parte;
        delete copia.peso;
      }
      return copia;
    });
    if (lista.length) c.evaluaciones = lista;
    else delete c.evaluaciones;
  });
}

export interface NotasGuardadas {
  estructura: EstructuraCursada | null;
  evaluaciones: Evaluacion[];
  /** Sin esta clave no se toca cómo se aprueba; null vuelve a lo que viene por defecto. */
  criterio?: CriterioAprobacion | null;
}

/** Guarda de una vez lo que arma «Personalizar mis notas». */
export function guardarNotas(datos: DatosUsuario, materiaId: Id, cursadaId: string, n: NotasGuardadas): DatosUsuario {
  const nuevo = guardarEstructura(datos, materiaId, cursadaId, n.estructura, n.evaluaciones);
  return n.criterio === undefined || nuevo === datos ? nuevo : fijarCriterio(nuevo, materiaId, cursadaId, n.criterio);
}

/** Guarda cómo se aprueba la cursada; las notas de color salen de ahí para que no se contradigan. */
export function fijarCriterio(datos: DatosUsuario, materiaId: Id, cursadaId: string, criterio: CriterioAprobacion | null): DatosUsuario {
  return editarCursada(datos, materiaId, cursadaId, c => {
    if (!criterio) {
      delete c.criterio;
      delete c.umbrales;
      return;
    }
    c.criterio = criterio;
    const de = (x: CondicionNotas, otra: number) => x.promedioMin ?? x.cadaInstanciaMin ?? otra;
    c.umbrales = { promocion: de(criterio.promocion, 8), regular: de(criterio.regular, 6) };
  });
}

export function fijarUmbrales(datos: DatosUsuario, materiaId: Id, cursadaId: string, umbrales: Umbrales | null): DatosUsuario {
  return editarCursada(datos, materiaId, cursadaId, c => {
    if (umbrales) c.umbrales = umbrales;
    else delete c.umbrales;
  });
}

// ---------- Sistemas de notas ----------

/** Usa un sistema de notas en una cursada: arma las evaluaciones (sin perder notas) y fija cómo se aprueba. */
export function usarSistemaNotas(datos: DatosUsuario, materiaId: Id, cursadaId: string, sistema: SistemaNotas, nuevoId: () => Id): DatosUsuario {
  const c = datos.materias.find(m => m.materiaId === materiaId)?.cursadas.find(x => x.id === cursadaId);
  if (!c) return datos;
  const r = aplicarSistema(c, sistema, nuevoId);
  const nuevo = guardarEstructura(datos, materiaId, cursadaId, r.estructura, r.evaluaciones);
  return nuevo === datos ? datos : fijarCriterio(nuevo, materiaId, cursadaId, r.criterio);
}

/**
 * «Usar la estructura de la cátedra»: arma en la cursada las partes de una regla por puntos o por partes, con los ids de
 * la regla para que las notas cuenten para ella. Las notas se conservan como al usar un sistema; el criterio propio se
 * saca porque ahora decide la regla. Con otra regla, o sin la cursada, no cambia nada.
 */
export function usarEstructuraDeRegla(datos: DatosUsuario, materiaId: Id, cursadaId: string, regla: ReglaCursada, nuevoId: () => Id): DatosUsuario {
  const c = datos.materias.find(m => m.materiaId === materiaId)?.cursadas.find(x => x.id === cursadaId);
  const de = estructuraDeCatedra(regla);
  if (!c || !de) return datos;
  const partes = de.estructura.partes;
  const r = aplicarSistema(c, { id: '', nombre: '', evaluaciones: de.evaluaciones, partes, criterio: { promocion: {}, regular: {} } }, nuevoId);
  // aplicarSistema crea partes con ids nuevos, en el mismo orden: se vuelven a los de la regla
  const id = new Map((r.estructura?.partes ?? []).map((p, i) => [p.id, partes[i]!.id]));
  const evaluaciones = r.evaluaciones.map(e => (e.parte && id.has(e.parte) ? { ...e, parte: id.get(e.parte)! } : e));
  const nuevo = guardarEstructura(datos, materiaId, cursadaId, de.estructura, evaluaciones);
  return nuevo === datos ? datos : fijarCriterio(nuevo, materiaId, cursadaId, null);
}

/** Guarda (o reemplaza, con el mismo id) un sistema propio para reutilizarlo. */
export function guardarSistemaNotas(datos: DatosUsuario, sistema: SistemaNotas): DatosUsuario {
  const copia = structuredClone(datos);
  copia.sistemasNotas = [...(copia.sistemasNotas ?? []).filter(x => x.id !== sistema.id), structuredClone(sistema)];
  return legible(datos, copia);
}

export function quitarSistemaNotas(datos: DatosUsuario, id: Id): DatosUsuario {
  const copia = structuredClone(datos);
  const lista = (copia.sistemasNotas ?? []).filter(x => x.id !== id);
  if (lista.length) copia.sistemasNotas = lista;
  else delete copia.sistemasNotas;
  return copia;
}
