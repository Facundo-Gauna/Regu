// «Contanos»: qué se manda y cómo se ve. Puro (se prueba en Node). Nunca incluye notas ni materias cargadas:
// solo lo que la persona escribe, el contexto del aviso desde donde llegó y, si quiere, datos técnicos.

export type TipoFeedback = 'error' | 'regla' | 'idea' | 'otro';

export const TIPOS: readonly { clave: TipoFeedback; texto: string }[] = [
  { clave: 'error', texto: 'Algo anda mal' },
  { clave: 'regla', texto: 'Una regla o dato está mal' },
  { clave: 'idea', texto: 'Una idea' },
  { clave: 'otro', texto: 'Otra cosa' },
];

// Los mismos límites que api/feedback.ts (un test los compara)
export const MENSAJE_MIN = 10;
export const MENSAJE_MAX = 2000;
export const CONTEXTO_MAX = 200;

export interface DatosTecnicos { version: string; pantalla: string; navegador: string; tema: string }

// Qué dato está mal y por qué: listas cerradas, las mismas que valida api/feedback.ts (un test las compara)
export const DATOS_AVISO = ['correlativas', 'cuatrimestre', 'horario', 'notas', 'electivas', 'titulo', 'otro'] as const;
export type DatoAviso = (typeof DATOS_AVISO)[number];

export const NOMBRE_DATO: Record<DatoAviso, string> = {
  correlativas: 'Correlativas', cuatrimestre: 'Cuatrimestre', horario: 'Horario', notas: 'Notas para aprobar',
  electivas: 'Electivas', titulo: 'Título', otro: 'Otro dato',
};

export const MOTIVOS = {
  'falta-correlativa': 'Falta una correlativa',
  'sobra-correlativa': 'Sobra una correlativa',
  'condicion-correlativa': 'Pide regular y es aprobada (o al revés)',
  'otro-cuatrimestre': 'Es en otro cuatrimestre',
  anual: 'Es anual (o no lo es)',
  'otro-horario': 'Es otro día u horario',
  'mi-catedra': 'En mi cátedra es distinto',
  'nota-promocion': 'Se promociona con otra nota',
  'nota-regular': 'Se regulariza con otra nota',
  'otras-horas': 'Las horas son otras',
  'falta-electiva': 'Falta una electiva',
  'sobra-electiva': 'Hay una que no se dicta',
  'otras-condiciones': 'Pide otras cosas',
  'otro-nombre': 'Se llama distinto',
  desactualizado: 'Está desactualizado',
  otra: 'Otra cosa',
} as const;
export type MotivoFeedback = keyof typeof MOTIVOS;

export const MOTIVOS_POR_DATO: Record<DatoAviso, readonly MotivoFeedback[]> = {
  correlativas: ['falta-correlativa', 'sobra-correlativa', 'condicion-correlativa', 'otra'],
  cuatrimestre: ['otro-cuatrimestre', 'anual', 'otra'],
  horario: ['otro-horario', 'otra'],
  notas: ['mi-catedra', 'nota-promocion', 'nota-regular', 'otra'],
  electivas: ['otras-horas', 'falta-electiva', 'sobra-electiva', 'falta-correlativa', 'otra'],
  titulo: ['otras-condiciones', 'otro-nombre', 'otra'],
  otro: ['desactualizado', 'mi-catedra', 'otra'],
};

/** Lo que trae el botón «Avisar que está mal»: ids y tipo de dato. El resto sale del modelo. */
export interface AvisoRef { desde: 'regla'; titulo: string; materiaId?: string; dato?: DatoAviso }

export interface ContextoFeedback {
  desde: 'regla';
  titulo: string;
  materia?: string;
  dato?: DatoAviso;
  carrera?: string;
  plan?: string;
  /** Lo que Regu muestra hoy. */
  actual?: string;
  motivo?: MotivoFeedback;
}
export interface EnvioFeedback {
  tipo: TipoFeedback;
  mensaje: string;
  tecnico?: DatosTecnicos;
  contexto?: ContextoFeedback;
  /** Campo trampa: una persona no lo ve; si llega con algo, lo escribió un bot. */
  sitio_web: string;
}

/** El cuestionario «¿Nos das una mano?»: un envío por ronda. No es un tipo que se elija en Contanos. */
export const DATOS_MAX_RESPUESTAS = 3;
export interface RespuestaDato { id: string; pregunta: string; respuesta: string; detalle?: string }
export interface EnvioDatos {
  tipo: 'dato';
  carrera: string;
  plan: string;
  respuestas: RespuestaDato[];
  sitio_web: string;
}

/** Con un motivo elegido el mensaje es opcional; «Otra cosa» sola no dice qué está mal. */
export const mensajeOpcional = (motivo?: MotivoFeedback): boolean => motivo !== undefined && motivo !== 'otra';

export function validarMensaje(mensaje: string, motivo?: MotivoFeedback): string | null {
  const largo = mensaje.trim().length;
  if (!mensajeOpcional(motivo) && largo < MENSAJE_MIN) return `Escribí al menos ${MENSAJE_MIN} caracteres.`;
  if (largo > MENSAJE_MAX) return `El mensaje no puede pasar de ${MENSAJE_MAX} caracteres.`;
  return null;
}

export function armarEnvio(f: { tipo: TipoFeedback; mensaje: string; incluirTecnico: boolean; tecnico: DatosTecnicos; contexto?: ContextoFeedback; trampa?: string }): EnvioFeedback {
  return {
    tipo: f.tipo,
    mensaje: f.mensaje.trim(),
    ...(f.incluirTecnico ? { tecnico: f.tecnico } : {}),
    ...(f.contexto ? { contexto: f.contexto } : {}),
    sitio_web: f.trampa ?? '',
  };
}

/** Todo lo que acompaña al tipo y al mensaje, con los nombres que ve la persona. */
export function camposDelEnvio(e: EnvioFeedback): [string, string][] {
  const c = e.contexto;
  const datos: [string, string | undefined][] = [
    ['Carrera', c?.carrera],
    ['Plan', c?.plan],
    ['Sobre', c?.titulo],
    ['Materia', c?.materia],
    ['Dato', c?.dato && NOMBRE_DATO[c.dato]],
    ['Regu muestra', c?.actual],
    ['Motivo', c?.motivo && MOTIVOS[c.motivo]],
    ['Versión', e.tecnico?.version],
    ['Pantalla', e.tecnico?.pantalla],
    ['Navegador', e.tecnico?.navegador],
    ['Tema', e.tecnico?.tema],
  ];
  return datos.filter((d): d is [string, string] => !!d[1]);
}

export const nombreTipo = (tipo: TipoFeedback): string => TIPOS.find(t => t.clave === tipo)?.texto ?? tipo;

export function textoParaCompartir(e: EnvioFeedback): string {
  const lineas = camposDelEnvio(e).map(([k, v]) => `${k}: ${v}`);
  return [`Regu · ${nombreTipo(e.tipo)}`, '', e.mensaje, ...(lineas.length ? ['', ...lineas] : [])].join('\n');
}

/**
 * Safari: el número sale de un «Version/N» que tenga «Safari» después, en el mismo renglón (como /Version\/(\d+).*Safari/),
 * en una sola pasada aunque haya muchos «Version/».
 */
const FINES_DE_RENGLON = '\n\r\u2028\u2029';

function versionDeSafari(ua: string): string | undefined {
  let safari = -1;
  let corte = -1;
  for (const m of ua.matchAll(/Version\/(\d+)/g)) {
    if (safari < m.index) safari = ua.indexOf('Safari', m.index);
    if (safari < 0) return undefined;
    if (corte < m.index) {
      corte = m.index;
      while (corte < ua.length && !FINES_DE_RENGLON.includes(ua[corte]!)) corte++;
    }
    if (safari < corte) return m[1];
  }
  return undefined;
}

/** «Firefox 140 · Android»: alcanza para reproducir un problema sin mandar el user agent entero. */
export function resumirNavegador(ua: string): string {
  // El orden importa: Edge y Chrome también dicen «Safari», y Edge dice «Chrome»
  const navegadores: [string, RegExp | null][] = [
    ['Edge', /Edg\w*\/(\d+)/],
    ['Samsung Internet', /SamsungBrowser\/(\d+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
    ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
    ['Safari', null],
  ];
  const sistemas: [string, RegExp][] = [['Android', /Android/], ['iOS', /iPhone|iPad|iPod/], ['Windows', /Windows/], ['macOS', /Mac OS X/], ['Linux', /Linux/]];
  let navegador: string | undefined;
  for (const [nombre, patron] of navegadores) {
    const version = patron ? patron.exec(ua)?.[1] : versionDeSafari(ua);
    if (version) { navegador = `${nombre} ${version}`; break; }
  }
  const sistema = sistemas.find(([, patron]) => patron.test(ua))?.[0];
  return [navegador, sistema].filter(Boolean).join(' · ') || 'Desconocido';
}

export function contextoDesde(p: { desde?: string | undefined; titulo?: string | undefined; materiaId?: string | undefined; dato?: DatoAviso | undefined }, nombreMateria: (id: string) => string | undefined): ContextoFeedback | undefined {
  if (p.desde !== 'regla' || !p.titulo) return undefined;
  const materia = p.materiaId ? nombreMateria(p.materiaId) : undefined;
  return { desde: 'regla', titulo: p.titulo.slice(0, CONTEXTO_MAX), ...(materia ? { materia } : {}), ...(p.dato ? { dato: p.dato } : {}) };
}

/** Qué le pasó al envío, según lo que contestó el servidor (null = no hubo respuesta: sin red o tiempo agotado). */
export function resultadoDeEnvio(status: number | null): 'enviado' | 'tope' | 'servidor' | 'red' {
  if (status === null) return 'red';
  // Solo 201 vale: un hosting sin la función puede responder 200 con la propia app
  if (status === 201) return 'enviado';
  if (status === 429) return 'tope';
  return 'servidor';
}

/** Manda un envío a la función y cuenta qué pasó. Nunca lanza. */
export async function mandarEnvio(url: string, envio: EnvioFeedback | EnvioDatos, pedir: typeof fetch = fetch): Promise<ReturnType<typeof resultadoDeEnvio>> {
  try {
    const r = await pedir(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(envio),
      signal: AbortSignal.timeout(15_000),
    });
    return resultadoDeEnvio(r.status);
  } catch {
    return 'red'; // sin conexión o se agotó el tiempo
  }
}
