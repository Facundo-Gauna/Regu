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

export function detectarPagina(entrada: string): TipoPagina {
  if (/class\s*=\s*["'][^"']*\buser-grade\b/i.test(entrada) || /<title>\s*Usuario\s*\|[^|<]+\|\s*CVFRVM/i.test(entrada)) return 'campus';
  const texto = aTexto(entrada);
  if (/Plan:\s*\d{4}\s*[-–]\s*A[ñn]o\s+Cursado:\s*\d{4}/i.test(texto)) return 'cursando';
  if (/\bFecha\s+Materia\s+Nota\b/i.test(texto) || /(^|\s)\d{2}-\d{2}-\d{4}\s+\S[^\n]*?\s+\d{1,2}\s*\([^)]*\)/.test(texto)) return 'examenes';
  if (/(^|[^\p{L}])Anal[ií]tica(?!\p{L})/u.test(texto) || /metabase/i.test(entrada)) return 'analiticas';
  if (/\bInscripciones\b|\btribunales\b|\bTurnos\b/i.test(texto)) return 'inscripcion';
  return 'desconocida';
}
