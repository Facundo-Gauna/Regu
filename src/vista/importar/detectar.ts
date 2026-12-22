// Qué página pegó o subió la persona, por su contenido (no por el nombre del archivo). El menú de autogestión aparece en
// todas sus páginas («Materias Cursando», «Analíticas», «Inscripción a Exámenes»), así que no sirve para reconocerlas.

import { parsearHtml, textoConLineas } from './html.ts';

export type TipoPagina = 'campus' | 'examenes' | 'cursando' | 'analiticas' | 'inscripcion' | 'desconocida';

export const MENSAJES_PAGINA: Record<Exclude<TipoPagina, 'campus' | 'examenes' | 'cursando'>, string> = {
  analiticas: 'Es la página de Analíticas de autogestión: solo muestra totales en un panel, así que no hay nada para importar. Probá con «Exámenes» o «Materias cursando».',
  inscripcion: 'Es una página de inscripción: lista las materias en las que te podés anotar, no tus notas, así que no hay nada para importar.',
  desconocida: 'No reconocemos esta página. Se puede importar «Calificaciones → Usuario» del campus (el .html guardado o su código) y, de autogestión, el texto de «Exámenes» o de «Materias cursando».',
};

/** true si es código HTML (una página guardada o su código fuente) y no texto copiado. */
export const esHtml = (texto: string): boolean => /<\s*(html|body|table|div|head)\b/i.test(texto);

/** El texto visible de una página guardada, en renglones; el texto pegado queda igual. */
export function aTexto(texto: string): string {
  return esHtml(texto) ? textoConLineas(parsearHtml(texto)) : texto;
}

/**
 * ¿Hay una fila «fecha materia nota (en letras)»? Es /(^|\s)\d{2}-\d{2}-\d{4}\s+\S[^\n]*?\s+\d{1,2}\s*\([^)]*\)/
 * hecho palabra por palabra, en una sola pasada: después de la fecha, algo en un mismo renglón y después la nota.
 */
function pareceFilaDeExamen(texto: string): boolean {
  const palabras = [...texto.matchAll(/\S+/g)];
  const n = palabras.length;
  const ultimoCierre = texto.lastIndexOf(')');
  // La nota: una o dos cifras y enseguida (o después de espacios) un paréntesis que se cierra más adelante
  const esNota = (k: number): boolean => {
    const p = palabras[k]!;
    const cifras = /^\d{1,2}(?=\(|$)/.exec(p[0]);
    if (!cifras) return false;
    const abre = cifras[0].length < p[0].length ? p.index + cifras[0].length : palabras[k + 1]?.index;
    return abre !== undefined && texto[abre] === '(' && abre < ultimoCierre;
  };
  // ultimaDelRenglon[j]: la última palabra del renglón de la palabra j; proximaNota[k]: la primera nota desde k
  const ultimaDelRenglon = new Array<number>(n);
  for (let j = n - 1; j >= 0; j--) {
    const siguiente = palabras[j + 1];
    const mismoRenglon = siguiente !== undefined && !texto.slice(palabras[j]!.index, siguiente.index).includes('\n');
    ultimaDelRenglon[j] = mismoRenglon ? ultimaDelRenglon[j + 1]! : j;
  }
  const proximaNota = new Array<number>(n + 1).fill(n);
  for (let k = n - 1; k >= 0; k--) proximaNota[k] = esNota(k) ? k : proximaNota[k + 1]!;
  for (let i = 0; i + 2 < n; i++) {
    if (!/^\d{2}-\d{2}-\d{4}$/.test(palabras[i]![0])) continue;
    const nota = proximaNota[i + 2]!;
    if (nota < n && nota <= ultimaDelRenglon[i + 1]! + 1) return true;
  }
  return false;
}

export function detectarPagina(entrada: string): TipoPagina {
  if (/class\s*=\s*["'][^"']*\buser-grade\b/i.test(entrada) || /<title>\s*Usuario\s*\|[^|<]+\|\s*CVFRVM/i.test(entrada)) return 'campus';
  const texto = aTexto(entrada);
  if (/Plan:\s*\d{4}\s*[-–]\s*A[ñn]o\s+Cursado:\s*\d{4}/i.test(texto)) return 'cursando';
  if (/\bFecha\s+Materia\s+Nota\b/i.test(texto) || pareceFilaDeExamen(texto)) return 'examenes';
  if (/(^|[^\p{L}])Anal[ií]tica(?!\p{L})/u.test(texto) || /metabase/i.test(entrada)) return 'analiticas';
  if (/\bInscripciones\b|\btribunales\b|\bTurnos\b/i.test(texto)) return 'inscripcion';
  return 'desconocida';
}
