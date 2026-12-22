// Ruta absoluta de un programa externo, buscada en carpetas fijas del sistema y no en el PATH heredado: así nadie puede
// colar otro programa con el mismo nombre en una carpeta del PATH. La variable de entorno indicada permite apuntar a otra
// ubicación (por ejemplo, FIREFOX=/opt/firefox/firefox).

import { accessSync, constants } from 'node:fs';
import { isAbsolute, join } from 'node:path';

const CARPETAS = ['/usr/bin', '/usr/local/bin', '/bin', '/snap/bin', '/opt/homebrew/bin', '/Applications/Firefox.app/Contents/MacOS'];

export function ejecutable(nombre, variable) {
  const elegido = process.env[variable];
  if (elegido) {
    if (!isAbsolute(elegido)) throw new Error(`${variable} tiene que ser una ruta absoluta (llegó «${elegido}»)`);
    return elegido;
  }
  for (const carpeta of CARPETAS) {
    const ruta = join(carpeta, nombre);
    try {
      accessSync(ruta, constants.X_OK);
      return ruta;
    } catch {
      // no está en esta carpeta
    }
  }
  throw new Error(`No encontré «${nombre}» en ${CARPETAS.join(', ')}. Indicá la ruta absoluta con ${variable}=/ruta/a/${nombre}`);
}
