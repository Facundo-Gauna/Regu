// Función de Vercel: POST /api/feedback. Recibe lo que se manda desde «Contanos» y crea un issue en un repo privado.
// Sin imports locales a propósito: así no depende de cómo Vercel resuelva archivos .ts de otras carpetas.
// El token vive solo acá (variables de entorno). El contenido del mensaje no se escribe en los logs.

export const LIMITES = { mensajeMin: 10, mensajeMax: 2000, contextoMax: 200, cuerpoMax: 8192, porHora: 5, respuestasMax: 3 };

export const ETIQUETAS = {
  error: 'Algo anda mal',
  regla: 'Una regla o dato está mal',
  idea: 'Una idea',
  otro: 'Otra cosa',
} as const;
type Tipo = keyof typeof ETIQUETAS;

// Listas cerradas de un aviso de «dato mal» (las mismas de src/vista/feedback.ts)
export const DATOS = {
  correlativas: 'Correlativas', cuatrimestre: 'Cuatrimestre', horario: 'Horario', notas: 'Notas para aprobar',
  electivas: 'Electivas', titulo: 'Título', otro: 'Otro dato',
} as const;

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

const CLAVES_TECNICO = ['version', 'pantalla', 'navegador', 'tema'] as const;
// En este orden salen en la tabla
const CLAVES_CONTEXTO = ['carrera', 'plan', 'titulo', 'materia', 'dato', 'actual', 'motivo'] as const;
const NOMBRES: Record<string, string> = { version: 'Versión', pantalla: 'Pantalla', navegador: 'Navegador', tema: 'Tema', titulo: 'Sobre', materia: 'Materia', carrera: 'Carrera', plan: 'Plan', dato: 'Dato a revisar', actual: 'Regu muestra', motivo: 'Motivo' };
// Lo que en la tabla se escribe con su nombre, no con la clave
const LISTAS: Record<string, Record<string, string>> = { dato: DATOS, motivo: MOTIVOS };

export interface Entorno { GITHUB_TOKEN?: string | undefined; FEEDBACK_REPO?: string | undefined; ORIGENES_PERMITIDOS?: string | undefined }

interface Contexto {
  desde: 'regla';
  titulo: string;
  carrera?: string;
  plan?: string;
  materia?: string;
  dato?: keyof typeof DATOS;
  actual?: string;
  motivo?: keyof typeof MOTIVOS;
}

export interface EnvioValido {
  tipo: Tipo;
  mensaje: string;
  tecnico?: Record<string, string>;
  contexto?: Contexto;
  sitio_web: string;
}

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Solo las claves conocidas, solo texto, recortado. */
function elegir(x: unknown, claves: readonly string[]): Record<string, string> {
  const r: Record<string, string> = {};
  if (!esObjeto(x)) return r;
  for (const k of claves) {
    const v = x[k];
    if (typeof v === 'string' && v) r[k] = v.slice(0, LIMITES.contextoMax);
  }
  return r;
}

/** El contexto, solo si tiene título; dato y motivo, solo si están en sus listas. */
function elegirContexto(x: unknown): Contexto | undefined {
  const c = elegir(x, CLAVES_CONTEXTO);
  if (!c['titulo']) return undefined;
  for (const [clave, lista] of Object.entries(LISTAS)) if (c[clave] && !Object.hasOwn(lista, c[clave])) delete c[clave];
  return { desde: 'regla', ...c } as Contexto;
}

export function validarEnvio(x: unknown): EnvioValido | null {
  if (!esObjeto(x)) return null;
  const { tipo, mensaje } = x;
  if (typeof tipo !== 'string' || !Object.hasOwn(ETIQUETAS, tipo) || typeof mensaje !== 'string') return null;
  const texto = mensaje.trim();
  const contexto = elegirContexto(x['contexto']);
  // Con un motivo elegido el mensaje es opcional; «Otra cosa» sola no dice qué está mal
  const minimo = contexto?.motivo && contexto.motivo !== 'otra' ? 0 : LIMITES.mensajeMin;
  if (texto.length < minimo || texto.length > LIMITES.mensajeMax) return null;
  const tecnico = elegir(x['tecnico'], CLAVES_TECNICO);
  return {
    tipo: tipo as Tipo,
    mensaje: texto,
    ...(Object.keys(tecnico).length ? { tecnico } : {}),
    ...(contexto ? { contexto } : {}),
    sitio_web: '',
  };
}

// ---------- Respuestas del cuestionario «¿Nos das una mano?» (un envío por ronda) ----------

const ETIQUETA_DATOS = 'Datos de una carrera';

interface Respuesta { id: string; pregunta: string; respuesta: string; detalle?: string }
export interface DatosValidos { carrera: string; plan: string; respuestas: Respuesta[] }

/** Texto recortado; vacío si no es texto. */
const textoCorto = (x: unknown): string => (typeof x === 'string' ? x.trim().slice(0, LIMITES.contextoMax) : '');

function elegirRespuesta(x: unknown): Respuesta | null {
  if (!esObjeto(x) || (x['detalle'] !== undefined && typeof x['detalle'] !== 'string')) return null;
  const [id, pregunta, respuesta, detalle] = [x['id'], x['pregunta'], x['respuesta'], x['detalle']].map(textoCorto);
  if (!id || !pregunta || !respuesta) return null;
  return { id, pregunta, respuesta, ...(detalle ? { detalle } : {}) };
}

export function validarDatos(x: unknown): DatosValidos | null {
  if (!esObjeto(x) || x['tipo'] !== 'dato') return null;
  const carrera = textoCorto(x['carrera']);
  const plan = textoCorto(x['plan']);
  const lista: unknown = x['respuestas'];
  if (!carrera || !plan || !Array.isArray(lista) || !lista.length || lista.length > LIMITES.respuestasMax) return null;
  const respuestas = lista.map(elegirRespuesta).filter(r => r !== null);
  return respuestas.length === lista.length ? { carrera, plan, respuestas } : null;
}

export function armarIssueDatos({ carrera, plan, respuestas }: DatosValidos): { title: string; body: string; labels: string[] } {
  const cuantas = respuestas.length === 1 ? '1 respuesta' : `${respuestas.length} respuestas`;
  const filas = respuestas.map(r => `| ${[r.pregunta, r.respuesta, r.detalle ?? '', r.id].map(celda).join(' | ')} |`);
  return {
    title: `[${ETIQUETA_DATOS}] ${carrera.replace(/\s+/g, ' ')} · ${cuantas}`,
    body: ['| Dato | Valor |', '|---|---|', `| Carrera | ${celda(carrera)} |`, `| Plan | ${celda(plan)} |`, '',
      '| Pregunta | Respuesta | Detalle | Id |', '|---|---|---|---|', ...filas].join('\n'),
    labels: ['dato'],
  };
}

/** El issue de cualquiera de los dos envíos; null si no vale. */
function issueDe(x: unknown) {
  if (esObjeto(x) && x['tipo'] === 'dato') {
    const datos = validarDatos(x);
    return datos && armarIssueDatos(datos);
  }
  const envio = validarEnvio(x);
  return envio && armarIssue(envio);
}

/** Cerca de bloque de código más larga que cualquier corrida de comillas invertidas del texto: no se puede «salir» de ella. */
export function cerca(texto: string): string {
  const mayor = Math.max(0, ...(texto.match(/`+/g) ?? []).map(c => c.length));
  return '`'.repeat(Math.max(3, mayor + 1));
}

/** Texto seguro para una celda de tabla: una línea, sin formato y sin mencionar a nadie. */
export function celda(v: string): string {
  return v
    .replace(/\s+/g, ' ')
    .slice(0, LIMITES.contextoMax)
    .replace(/[\\`*_[\]<>|]/g, '\\$&')
    .replace(/@/g, '@​');
}

const nombrar = (k: string, v: string) => LISTAS[k]?.[v] ?? v;

/** Sin mensaje, el título dice el motivo y de qué habla. */
function resumen({ mensaje, contexto }: EnvioValido): string {
  const texto = mensaje || [contexto?.motivo && MOTIVOS[contexto.motivo], contexto?.materia ?? contexto?.titulo].filter(Boolean).join(' · ');
  return Array.from(texto.replace(/\s+/g, ' ')).slice(0, mensaje ? 60 : 100).join('');
}

function bloqueDeMensaje(mensaje: string): string[] {
  if (!mensaje) return ['Sin mensaje: eligieron un motivo.'];
  const marca = cerca(mensaje);
  return [`${marca}text`, mensaje, marca];
}

export function armarIssue(e: EnvioValido): { title: string; body: string; labels: string[] } {
  const datos: [string, unknown][] = [...Object.entries(e.contexto ?? {}), ...Object.entries(e.tecnico ?? {})];
  const filas = datos.filter(([k]) => k !== 'desde').map(([k, v]) => `| ${NOMBRES[k] ?? celda(k)} | ${celda(nombrar(k, String(v)))} |`);
  return {
    title: `[${ETIQUETAS[e.tipo]}] ${resumen(e)}`,
    body: [...bloqueDeMensaje(e.mensaje), ...(filas.length ? ['', '| Dato | Valor |', '|---|---|', ...filas] : [])].join('\n'),
    labels: [e.tipo],
  };
}

/** Tope en memoria. Es aproximado: Vercel puede tener varias copias de la función. */
export function crearLimitador(max: number, ventanaMs: number, ahora: () => number = Date.now): (clave: string) => boolean {
  const usos = new Map<string, number[]>();
  return clave => {
    const t = ahora();
    for (const [k, v] of usos) if (v.every(u => t - u >= ventanaMs)) usos.delete(k);
    const recientes = (usos.get(clave) ?? []).filter(u => t - u < ventanaMs);
    const permitido = recientes.length < max;
    if (permitido) recientes.push(t);
    usos.set(clave, recientes);
    return permitido;
  };
}

/** Saca las barras del final («https://x.com//» → «https://x.com»), sin expresión regular que pueda tardar de más. */
function sinBarrasAlFinal(s: string): string {
  let fin = s.length;
  while (fin > 0 && s[fin - 1] === '/') fin--;
  return s.slice(0, fin);
}

const responder = (status: number, cuerpo: { ok: true } | { error: string }) => Response.json(cuerpo, { status });

export async function manejar(req: Request, entorno: Entorno, deps: { fetch: typeof fetch; limitar: (clave: string) => boolean }): Promise<Response> {
  if (req.method !== 'POST') return responder(405, { error: 'Método no permitido' });
  const origenes = (entorno.ORIGENES_PERMITIDOS ?? '').split(',').map(o => sinBarrasAlFinal(o.trim())).filter(Boolean);
  const origen = req.headers.get('origin');
  if (!origen || !origenes.includes(origen)) return responder(403, { error: 'Origen no permitido' });
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'desconocida';
  if (!deps.limitar(ip)) return responder(429, { error: 'Demasiados envíos' });

  const texto = await req.text();
  if (new TextEncoder().encode(texto).length >= LIMITES.cuerpoMax) return responder(400, { error: 'Demasiado largo' });
  let dato: unknown;
  try {
    dato = JSON.parse(texto);
  } catch {
    return responder(400, { error: 'No es JSON' });
  }
  // Campo trampa: se le dice que sí al bot y no se crea nada
  if (esObjeto(dato) && dato['sitio_web']) return responder(201, { ok: true });
  const issue = issueDe(dato);
  if (!issue) return responder(400, { error: 'Datos inválidos' });
  const { GITHUB_TOKEN: token, FEEDBACK_REPO: repo } = entorno;
  if (!token || !repo) {
    console.error('feedback: faltan GITHUB_TOKEN o FEEDBACK_REPO');
    return responder(500, { error: 'Falta configuración' });
  }
  try {
    const r = await deps.fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'regu-feedback',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(issue),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      // El motivo de GitHub (p. ej. «Bad credentials», «Not Found», «Validation Failed») va al log para diagnosticar; nunca el token.
      let motivo = '';
      try {
        const cuerpo = (await r.text()).slice(0, 300);
        const json = JSON.parse(cuerpo) as { message?: unknown };
        motivo = typeof json.message === 'string' ? json.message : cuerpo;
      } catch {
        motivo = '(sin detalle)';
      }
      console.error(`feedback: GitHub respondió ${r.status}: ${motivo}`);
      return responder(502, { error: 'No se pudo guardar' });
    }
  } catch {
    console.error('feedback: no se pudo llegar a GitHub');
    return responder(502, { error: 'No se pudo guardar' });
  }
  return responder(201, { ok: true });
}

const limitar = crearLimitador(LIMITES.porHora, 3_600_000);

export function POST(request: Request): Promise<Response> {
  return manejar(request, process.env, { fetch, limitar });
}
