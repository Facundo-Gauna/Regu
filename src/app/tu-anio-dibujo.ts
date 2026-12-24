// Dibujo de la tarjeta «Tu año en Regu» en un <canvas>, con los colores del tema que se está usando.

import { LETRAS, CAJA, GROSOR } from './marca.ts';
import { formatoNota, fraseMaterias, rachaTexto, type TuAnio, type Visibles } from '../vista/tu-anio.ts';

export type Formato = 'historia' | 'cuadrada';
export const MEDIDAS: Record<Formato, { ancho: number; alto: number }> = {
  historia: { ancho: 1080, alto: 1920 },
  cuadrada: { ancho: 1080, alto: 1080 },
};
export const URL_REGU = 'regu-utn-frvm.vercel.app';

/** Espera a que estén cargadas las dos familias (si no, el canvas dibuja con la tipografía de reemplazo). */
export async function cargarFuentes(): Promise<void> {
  if (!('fonts' in document)) return;
  try {
    await Promise.all(['500 48px Fraunces', '600 48px Fraunces', '500 48px Montserrat', '700 48px Montserrat', '800 48px Montserrat'].map(f => document.fonts.load(f, 'Regu 0123456789áéíóúñ')));
    await document.fonts.ready;
  } catch {
    // sin fuentes propias se dibuja igual con las de reemplazo
  }
}

interface Colores { fondo: string; superficie: string; texto: string; suave: string; borde: string; marca: string; cromo: string; cromoTexto: string; cromoAcento: string; aprobada: string; sobreMarca: string }

export function leerColores(el: Element = document.documentElement): Colores {
  const cs = getComputedStyle(el);
  const v = (n: string, resguardo: string) => cs.getPropertyValue(n).trim() || resguardo;
  return {
    fondo: v('--fondo', '#f7f4ef'), superficie: v('--superficie', '#fffdfa'), texto: v('--texto', '#221e19'), suave: v('--texto-suave', '#5f574d'),
    borde: v('--borde', '#e5ded2'), marca: v('--marca', '#f5a800'), cromo: v('--cromo', '#1a1a1a'), cromoTexto: v('--cromo-texto', '#ffffff'),
    cromoAcento: v('--cromo-acento', '#f5a800'), aprobada: v('--aprobada-fuerte', '#2e9e4a'), sobreMarca: v('--sobre-marca', '#1a1a1a'),
  };
}

const SERIF = "Fraunces, 'Iowan Old Style', Georgia, serif";
const SANS = "Montserrat, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

function rectRedondeado(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

function palabraRegu(c: CanvasRenderingContext2D, x: number, y: number, ancho: number, color: string) {
  const k = ancho / CAJA.ancho;
  c.save();
  c.translate(x - CAJA.x * k, y - CAJA.y * k);
  c.scale(k, k);
  c.strokeStyle = color;
  c.lineWidth = GROSOR;
  c.lineCap = 'butt';
  c.lineJoin = 'round';
  for (const l of LETRAS) {
    c.save();
    c.translate(l.x, 0);
    c.stroke(new Path2D(l.d));
    c.restore();
  }
  c.restore();
}

export function dibujarTarjeta(canvas: HTMLCanvasElement, t: TuAnio, carrera: string, v: Visibles, formato: Formato, col: Colores = leerColores()): void {
  const { ancho: W, alto: H } = MEDIDAS[formato];
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  if (!c) return;
  const alta = formato === 'historia';
  const margen = 84;
  const pie = alta ? 190 : 150;

  c.fillStyle = col.fondo;
  c.fillRect(0, 0, W, H);
  c.fillStyle = col.marca;
  c.fillRect(0, 0, W, alta ? 28 : 20);
  c.textBaseline = 'alphabetic';

  // Encabezado
  let y = alta ? 170 : 120;
  c.fillStyle = col.suave;
  c.font = `700 ${alta ? 34 : 30}px ${SANS}`;
  c.fillText('TU AÑO EN REGU', margen, y);
  y += alta ? 190 : 150;
  c.fillStyle = col.texto;
  c.font = `600 ${alta ? 190 : 150}px ${SERIF}`;
  c.fillText(String(t.anio), margen, y);
  y += alta ? 62 : 52;
  c.fillStyle = col.suave;
  c.font = `500 ${alta ? 34 : 30}px ${SANS}`;
  let linea = carrera;
  while (linea.length > 4 && c.measureText(linea).width > W - margen * 2) linea = `${linea.slice(0, -2)}…`;
  c.fillText(linea, margen, y);
  y += alta ? 70 : 50;

  const util = W - margen * 2;

  // Materias: la cifra grande
  if (v.materias) {
    c.fillStyle = col.texto;
    c.font = `600 ${alta ? 250 : 170}px ${SERIF}`;
    const base = y + (alta ? 210 : 140);
    c.fillText(String(t.aprobadasAnio), margen, base);
    const ancho = c.measureText(String(t.aprobadasAnio)).width;
    c.font = `800 ${alta ? 44 : 36}px ${SANS}`;
    c.fillStyle = col.texto;
    c.fillText(t.aprobadasAnio === 1 ? 'materia aprobada' : 'materias aprobadas', margen + ancho + 30, base - (alta ? 70 : 50));
    c.font = `500 ${alta ? 36 : 30}px ${SANS}`;
    c.fillStyle = col.suave;
    c.fillText(fraseMaterias(t).replace(/^\d+ este año · /, `este año · `), margen + ancho + 30, base - (alta ? 18 : 10));
    y = base + (alta ? 70 : 50);
  }

  // Avance
  if (v.avance) {
    c.font = `700 ${alta ? 34 : 28}px ${SANS}`;
    c.fillStyle = col.texto;
    c.fillText('Avance de la carrera', margen, y);
    c.textAlign = 'right';
    c.font = `600 ${alta ? 52 : 40}px ${SERIF}`;
    c.fillText(`${t.avancePct} %`, W - margen, y + 6);
    c.textAlign = 'left';
    y += 30;
    const alto = alta ? 34 : 26;
    rectRedondeado(c, margen, y, util, alto, alto / 2);
    c.fillStyle = col.borde;
    c.fill();
    if (t.avancePct > 0) {
      rectRedondeado(c, margen, y, Math.max(alto, (util * t.avancePct) / 100), alto, alto / 2);
      c.fillStyle = col.aprobada;
      c.fill();
    }
    y += alto + (alta ? 80 : 56);
  }

  // Tarjetas chicas: promedio, mejor nota, racha
  const celdas: { titulo: string; valor: string; detalle: string }[] = [];
  if (v.promedio) {
    celdas.push({
      titulo: 'Promedio',
      valor: t.promedioSinAplazos === null ? '—' : formatoNota(t.promedioSinAplazos),
      detalle: t.promedioConAplazos === null ? 'sin aplazos' : alta ? `sin aplazos · ${formatoNota(t.promedioConAplazos)} con aplazos` : `${formatoNota(t.promedioConAplazos)} con aplazos`,
    });
  }
  if (v.mejorNota) celdas.push({ titulo: 'Mejor nota', valor: t.mejorNota === null ? '—' : formatoNota(t.mejorNota).replace(',00', ''), detalle: 'del año' });
  if (v.racha) celdas.push({ titulo: 'Racha', valor: String(t.racha), detalle: alta ? rachaTexto(t.racha).replace(/^\d+ /, '') : t.racha === 1 ? 'final aprobado' : 'finales seguidos' });
  // En la cuadrada entra una sola fila: hasta tres columnas, para que ningún dato elegido quede afuera
  const columnas = Math.min(celdas.length, alta ? 2 : 3) || 1;
  const sep = 28;
  const ancC = (util - sep * (columnas - 1)) / columnas;
  const altC = alta ? 250 : 190;
  celdas.forEach((ce, i) => {
    const fila = Math.floor(i / columnas);
    const col_ = i % columnas;
    const x = margen + col_ * (ancC + sep);
    const yy = y + fila * (altC + sep);
    rectRedondeado(c, x, yy, ancC, altC, 28);
    c.fillStyle = col.superficie;
    c.fill();
    c.strokeStyle = col.borde;
    c.lineWidth = 3;
    c.stroke();
    c.fillStyle = col.suave;
    c.font = `700 ${alta ? 26 : 23}px ${SANS}`;
    c.fillText(ce.titulo.toUpperCase(), x + 32, yy + (alta ? 62 : 52));
    c.fillStyle = col.texto;
    c.font = `600 ${alta ? 100 : 78}px ${SERIF}`;
    c.fillText(ce.valor, x + 32, yy + (alta ? 164 : 134));
    c.fillStyle = col.suave;
    c.font = `500 ${alta ? 24 : 21}px ${SANS}`;
    let d = ce.detalle;
    while (d.length > 4 && c.measureText(d).width > ancC - 64) d = `${d.slice(0, -2)}…`;
    c.fillText(d, x + 32, yy + altC - (alta ? 30 : 24));
  });

  // Pie con la marca
  c.fillStyle = col.cromo;
  c.fillRect(0, H - pie, W, pie);
  const anchoMarca = alta ? 210 : 170;
  palabraRegu(c, margen, H - pie / 2 - (anchoMarca * CAJA.alto) / CAJA.ancho / 2, anchoMarca, col.cromoAcento);
  c.fillStyle = col.cromoTexto;
  c.textAlign = 'right';
  c.font = `600 ${alta ? 32 : 28}px ${SANS}`;
  c.fillText(URL_REGU, W - margen, H - pie / 2 + 11);
  c.textAlign = 'left';
}

/** La imagen PNG de la tarjeta (null si el navegador no pudo generarla). */
export function aBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise(res => canvas.toBlob(b => res(b), 'image/png'));
}
