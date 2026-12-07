/**
 * Compartir el backup desde el menú del sistema. Chrome en Android no deja compartir archivos
 * `.json` ni `application/json` (los trata como «potencialmente peligrosos»), así que se comparte
 * una copia como texto plano con extensión `.txt`. Se importa igual: lo que cuenta es el contenido.
 */
export const TIPO_PARA_COMPARTIR = 'text/plain';

export function nombreParaCompartir(nombre: string): string {
  return nombre.replace(/\.json$/i, '.txt');
}

export type ResultadoCompartir =
  | { estado: 'listo' }
  | { estado: 'cancelado' }
  | { estado: 'no-soportado'; mensaje: string }
  | { estado: 'error'; mensaje: string };

/** `error` es lo que lanzó `navigator.share` (o null si terminó bien). */
export function resultadoCompartir(error: { name?: string; message?: string } | null | undefined, soportado = true): ResultadoCompartir {
  if (!soportado) return { estado: 'no-soportado', mensaje: 'Este navegador no puede compartir archivos. Usá «Descargar backup».' };
  if (error === null) return { estado: 'listo' };
  if (error?.name === 'AbortError') return { estado: 'cancelado' };
  return { estado: 'error', mensaje: 'No se pudo compartir el backup. Usá «Descargar backup» y subí el archivo a tu Drive.' };
}
