// Tipos de los datos de referencia (datos/esquemas/*.schema.json) y del usuario (datos/README.md §4).

export type Id = string;
/** Fecha local en formato AAAA-MM-DD. */
export type Fecha = string;
export type Regimen = 'anual' | '1C' | '2C' | null;
export type Cuatrimestre = '1C' | '2C';

// ---------- Plan ----------

export interface Correlativas {
  cursar: { regularizadas: Id[]; aprobadas: Id[] };
  rendir: { aprobadas: Id[] | 'todas' };
}

interface ItemBase {
  id: Id;
  nombre: string;
  notas?: string;
  verificar?: string[];
}

export interface MateriaPlan extends ItemBase {
  numero: number | null;
  nivel: number;
  regimen: Regimen;
  regimenOrigen?: 'plan' | 'horario' | 'inferido' | 'usuario';
  horas?: number | null;
  correlativas: Correlativas;
  examenLibre?: boolean;
}

export interface PaqueteElectivas extends ItemBase {
  nivel: number;
  cuatrimestre?: Cuatrimestre | null;
  horasExigidas: number | null;
}

export interface Electiva extends ItemBase {
  numero?: number;
  regimen: Regimen;
  regimenOrigen?: 'plan' | 'horario' | 'inferido' | 'usuario';
  horas: number | null;
  paquetesSugeridos: Id[];
  correlativas: Correlativas;
  ofrecida?: string[];
}

export interface Requisito extends ItemBase {
  numero?: number | null;
  tipo: 'pps' | 'habilitacion' | 'pasantia' | 'seminario' | 'otro';
  nivel: number;
  horas?: number | null;
  horasUnidad?: 'reloj' | 'catedra';
  correlativas: Correlativas;
}

export interface Titulo extends ItemBase {
  tipo: 'intermedio' | 'final';
  hastaNivel: number | null;
  requisitosExtra?: Id[];
}

export interface Plan {
  schemaVersion: 1;
  tipo: 'plan';
  id: Id;
  institucion: { universidad: string; facultad: string };
  carrera: { id: Id; nombre: string; titulo: string; tipo?: string };
  anioPlan: number;
  versionDatos: string;
  niveles: number;
  cargaHorariaUltimoNivel?: number | null;
  materias: MateriaPlan[];
  paquetesElectivas: PaqueteElectivas[];
  electivas: Electiva[];
  requisitos: Requisito[];
  titulos: Titulo[];
}

// ---------- Calendario ----------

export interface CicloLectivo {
  id: number;
  inicio: Fecha | null;
  fin: Fecha;
}

export interface CuatrimestreCalendario {
  id: Id;
  ciclo: number;
  cuatrimestre: Cuatrimestre;
  inicio: Fecha;
  fin: Fecha;
  inscripcion?: { desde: Fecha; hasta: Fecha };
}

export interface PeriodoExamen {
  id: Id;
  tipo: 'turno' | 'mesas-moviles' | 'especial';
  desde: Fecha;
  hasta: Fecha;
  inscripcionDesde: Fecha | null;
  verificar?: string[];
}

export interface Calendario {
  schemaVersion: 1;
  tipo: 'calendario';
  id: Id;
  facultad: string;
  versionDatos: string;
  reglas?: {
    cierreInscripcionFinalHorasHabiles?: number;
    inscripcionCursadoDiasAntes?: number;
    inscripcionCursadoDiasDespues?: number;
  };
  ciclosLectivos: CicloLectivo[];
  cuatrimestres: CuatrimestreCalendario[];
  periodosExamen: PeriodoExamen[];
  recesos?: { nombre: string; desde: Fecha; hasta: Fecha }[];
  feriados: { fecha: Fecha; nombre: string }[];
  eventos?: { nombre: string; desde: Fecha; hasta: Fecha }[];
}

// ---------- Usuario ----------

export type ResultadoCursada = 'cursando' | 'aprobada-directa' | 'promocion-practica' | 'regular' | 'libre';

export type TipoEvaluacion = 'parcial' | 'tp' | 'recuperatorio' | 'otra';

/** Una evaluación de una cursada: parcial, trabajo práctico, recuperatorio. */
export interface Evaluacion {
  id: Id;
  nombre: string;
  tipo: TipoEvaluacion;
  /** null = todavía sin nota. */
  nota: number | null;
  fecha?: Fecha;
  /** Para un recuperatorio: la evaluación cuya nota reemplaza (lo elige el usuario). */
  reemplazaA?: Id;
  /** Parte de la estructura de la cursada a la que pertenece. */
  parte?: Id;
  /** Porcentaje dentro de su parte. Si ninguna de la parte lo tiene, valen todas igual. */
  peso?: number;
  /** Se aprueba o no, sin número: `nota` es null y no lleva porcentaje ni nota mínima. */
  conceptual?: true;
  /** Solo en una conceptual. Ausente = todavía sin cargar. */
  resultado?: ResultadoConceptual;
  /** Nota mínima propia, de 1 a 10. */
  minimo?: number;
  /** Qué frena no llegar (mínimo o conceptual). Ausente = promocionar y regularizar. */
  frena?: 'promocion';
  /** Cuenta solo si sube el promedio; nunca frena. */
  opcional?: true;
}

export type ResultadoConceptual = 'aprobado' | 'desaprobado';

/** Una parte de la cursada según el alumno: un resultado de aprendizaje, un bloque, o la lista entera. */
export interface ParteCursada {
  id: Id;
  nombre: string;
  /** Relativo a las demás partes: 1, 1 y 1 son tercios. */
  peso: number;
  /** «Cuentan las mejores N» entre las obligatorias con nota numérica. No va con porcentajes. */
  mejores?: number;
}

/** Cómo se aprueba esta cursada, según el alumno: nota mínima en cada instancia, en el promedio, o en las dos. */
export interface CriterioAprobacion {
  promocion: CondicionNotas;
  regular: CondicionNotas;
  /** Cuántas notas se toman en total, si se sabe. */
  instancias?: number;
}

export interface EstructuraCursada {
  partes: ParteCursada[];
  /** Nota mínima para dar una parte por aprobada. Si falta, 6 «sin confirmar». */
  minimoParte?: number;
  /** true: no hace falta aprobar cada parte por separado. */
  sinMinimo?: boolean;
  /** Notas de promoción y regularidad que trae la plantilla usada. Las que fije el alumno pesan más. */
  referencias?: Umbrales;
}

/** Notas de referencia para ver cómo viene la cursada. Las fija el usuario según la planificación de su cátedra. */
export interface Umbrales {
  promocion: number;
  regular: number;
}

/**
 * Condición de notas para promocionar o regularizar, según la planificación de una cátedra.
 * Solo expresa lo que se puede calcular con notas; lo demás (asistencia, laboratorios) va en `ReglaCursada.tambien`.
 */
export interface CondicionNotas {
  /** Cada instancia con nota debe llegar a este valor. */
  cadaInstanciaMin?: number;
  /** El promedio de las instancias debe llegar a este valor. */
  promedioMin?: number;
  /** true si la planificación dice "mayor a" y no "mayor o igual a" (hoy solo se muestra: la comparación es ≥). */
  estricto?: boolean;
}

/**
 * Condición de una regla de cátedra. En `tipo: 'notas'` vale lo de `CondicionNotas`; en `'puntos'` solo `puntosMin`;
 * en `'partes'`, `promedioMin` (promedio ponderado de las partes) y `partesAprobadasMin`.
 */
export interface CondicionRegla extends CondicionNotas {
  /** `tipo: 'puntos'`: puntos mínimos sobre `ReglaCursada.puntosTotal`. */
  puntosMin?: number;
  /** `tipo: 'partes'`: cuántas partes tienen que estar aprobadas (con su `min`). Si falta, todas. */
  partesAprobadasMin?: number;
}

/** Una parte de una regla ponderada (por ejemplo, un resultado de aprendizaje). */
export interface ParteRegla {
  /** Las evaluaciones del alumno la indican en `Evaluacion.parte`. */
  id: Id;
  nombre: string;
  /** Relativo a las demás partes: 1, 1 y 1 son tercios. */
  peso: number;
  /** Nota mínima para dar la parte por aprobada. */
  min: number;
  /** Qué la compone según la planificación, con su porcentaje dentro de la parte (suman 100). */
  componentes?: { nombre: string; peso: number }[];
}

/**
 * Regla de una cátedra para un ciclo, transcripta de su planificación. Es un dato de referencia, no del usuario.
 * - `'notas'`: mínimos por instancia y en el promedio.
 * - `'puntos'`: se suman puntos sobre `puntosTotal`; cada evaluación vale `peso` puntos y su nota (1 a 10) es la
 *   proporción obtenida.
 * - `'partes'`: partes ponderadas (`partes`), cada una con su mínimo; se pide un promedio de las partes.
 * - `'texto'`: no se puede expresar sin interpretar (redacción ambigua o contradictoria): se muestra y no se calcula.
 */
export interface ReglaCursada {
  materiaId: Id;
  ciclo: number;
  tipo: 'notas' | 'puntos' | 'partes' | 'texto';
  /** Cuántas notas componen la cursada; null = la planificación no lo dice. */
  instancias: number | null;
  promocion?: CondicionRegla;
  regular?: CondicionRegla;
  /** `tipo: 'puntos'`: cuántos puntos hay en total (ej. 100). */
  puntosTotal?: number;
  /** `tipo: 'partes'`: las partes ponderadas. */
  partes?: ParteRegla[];
  /** Lo que dice la planificación sobre recuperatorios, en una frase. */
  recuperatorios: string;
  /** Condiciones que las notas no pueden decidir (asistencia, laboratorios, actividades): dependen del usuario. */
  tambien: string[];
  /** La regla explicada en una frase, para mostrar. */
  resumen: string;
  fuente: { archivo: string; seccion: string; cita: string };
  /** Dudas de la transcripción. Con alguna, la regla se muestra como "a confirmar". */
  verificar: string[];
}

/** Día de cursado: de lunes a sábado. */
export type DiaSemana = 'lun' | 'mar' | 'mie' | 'jue' | 'vie' | 'sab';

/** Una franja del horario semanal de una cursada, cargada a mano. Horas en formato HH:MM (24 h); el fin es posterior al inicio. */
export interface FranjaHoraria {
  dia: DiaSemana;
  inicio: string;
  fin: string;
}

export interface Cursada {
  id: Id;
  /** Ciclo lectivo en que se cursó, ej. 2026. */
  ciclo: number;
  cuatrimestre: Cuatrimestre | 'anual';
  resultado: ResultadoCursada;
  /** Fecha de cierre del cursado (cuando se conoce el resultado). */
  fechaResultado?: Fecha;
  evaluaciones?: Evaluacion[];
  /** Cómo se calcula esta cursada, armado por el alumno. Sin esto, las notas son una lista simple. */
  estructura?: EstructuraCursada;
  /** Si falta, se usa la regla general (sin confirmar). */
  umbrales?: Umbrales;
  /** Lo que se pide para promocionar y regularizar. Pesa más que la regla transcripta. */
  criterio?: CriterioAprobacion;
  /** Terminó pero el resultado todavía está en duda: fecha en que lo dijo. No cambia el estado (sigue «cursando»). */
  enEspera?: Fecha;
  /** Horario semanal de la comisión, si la persona lo cargó. Sirve para avisar si dos cursadas se pisan. */
  horarios?: FranjaHoraria[];
}

export interface IntentoFinal {
  fecha: Fecha;
  resultado: 'aprobado' | 'insuficiente' | 'ausente';
  nota?: number;
  soloTeorico?: boolean;
}

export type FormaAprobacion = 'directa' | 'final' | 'equivalencia';

export interface Aprobacion {
  forma: FormaAprobacion;
  nota: number | null;
  fecha: Fecha;
  registradaEnMesa?: boolean;
}

export type EstadoForzado = 'no-cursada' | 'cursando' | 'regular' | 'aprobada' | 'recursar';

export interface DatosMateriaUsuario {
  materiaId: Id;
  cursadas: Cursada[];
  finales: IntentoFinal[];
  aprobacion?: Aprobacion;
  correccion?: { estado: EstadoForzado; motivo: string; fecha: Fecha };
}

export interface EleccionElectiva {
  electivaId: Id;
  paqueteId: Id;
  horas?: number;
}

export interface EstadoRequisitoUsuario {
  requisitoId: Id;
  estado: 'pendiente' | 'en-curso' | 'cumplido';
  fecha?: Fecha;
  horasCumplidas?: number;
}

export interface CorreccionPlan {
  ref: Id;
  /** Ruta con puntos dentro del ítem, ej. 'regimen' o 'correlativas.cursar.aprobadas'. */
  campo: string;
  valor: unknown;
  motivo?: string;
}

/**
 * Datos de calendario cargados por el usuario. Se combinan con los de referencia:
 * un ítem con el mismo id (o la misma fecha, en feriados) reemplaza al de referencia; el resto se agrega.
 */
export interface CalendarioUsuario {
  ciclosLectivos?: CicloLectivo[];
  cuatrimestres?: CuatrimestreCalendario[];
  periodosExamen?: PeriodoExamen[];
  feriados?: { fecha: Fecha; nombre: string }[];
}

/**
 * Un sistema de notas reutilizable: qué evaluaciones hay y cómo se aprueba. Se aplica a una cursada con un toque.
 * Las notas no se guardan acá: solo los nombres, las partes y los porcentajes.
 */
export interface SistemaNotas {
  id: Id;
  nombre: string;
  evaluaciones: ({ nombre: string; tipo: TipoEvaluacion; /** Índice en `partes`. */ parte?: number; peso?: number } & Pick<Evaluacion, 'conceptual' | 'minimo' | 'frena' | 'opcional'>)[];
  partes?: { nombre: string; peso: number; mejores?: number }[];
  criterio: CriterioAprobacion;
}

export interface DatosUsuario {
  perfil: { planId: Id; calendarioId: Id; anioIngreso: number };
  materias: DatosMateriaUsuario[];
  electivasElegidas: EleccionElectiva[];
  requisitos: EstadoRequisitoUsuario[];
  correccionesPlan?: CorreccionPlan[];
  /** Horas exigidas por paquete cargadas por el usuario cuando el plan no las trae. */
  horasPaquetes?: Record<Id, number>;
  /** Fechas que la facultad todavía no publicó en el calendario de referencia (ej. cursado del año siguiente). */
  calendario?: CalendarioUsuario;
  /** Sistemas de notas que armó el usuario para reutilizar en otras materias. */
  sistemasNotas?: SistemaNotas[];
}
