// El dibujo de un QR: un solo trazo con los módulos negros. La librería que lo codifica se le pasa desde afuera.

/**
 * Hasta acá se lee bien de una pantalla angosta: la versión 17 son 85 módulos, 93 con el margen, y en los 280 px que
 * quedan en un celular de 320 cada módulo mide 3 px (cerca de medio milímetro).
 */
export const VERSION_MAXIMA = 17;
/** El margen blanco que pide el estándar, en módulos. */
const MARGEN = 4;

type Codificar = (texto: string, opciones: { ecc: 'L'; boostEcc: boolean; maxVersion: number; border: number }) => { size: number; data: boolean[][] };

/** null si no entra en un QR que se lea bien. */
export function qrDe(texto: string, codificar: Codificar): { lado: number; trazo: string } | null {
  let qr: ReturnType<Codificar>;
  try {
    qr = codificar(texto, { ecc: 'L', boostEcc: true, maxVersion: VERSION_MAXIMA, border: MARGEN });
  } catch {
    return null;
  }
  let trazo = '';
  qr.data.forEach((fila, y) => {
    for (let x = 0; x < fila.length; x++) {
      if (!fila[x]) continue;
      let largo = 1;
      while (fila[x + largo]) largo++;
      trazo += `M${x} ${y}h${largo}v1h-${largo}z`;
      x += largo;
    }
  });
  return { lado: qr.size, trazo };
}
