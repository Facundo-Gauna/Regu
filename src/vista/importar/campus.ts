// Campus (Moodle) «Calificaciones → Usuario»: el .html guardado o su código. Se leen los ítems con nota y ponderación;
// el «Estado académico» y los totales se muestran solo como información; el resto se dice por qué no se importa.

import type { TipoEvaluacion } from '../../motor/tipos.ts';
import { esFechaValida } from '../../motor/fechas.ts';
import { normalizar } from '../materias.ts';
import { buscar, clases, parsearHtml, primero, tieneClase, textoDe, type Nodo } from './html.ts';

export interface ItemCampus {
  /** Categoría del campus (la del curso entero no cuenta: null). */
  categoria: string | null;
  nombre: string;
  tipo: TipoEvaluacion;
  /** De 1 a 10. */
  nota: number;
  peso?: number;
  fecha?: string;
}

export interface FilaInfo { nombre: string; valor: string }
export interface FilaDescartada { nombre: string; motivo: string; valor?: string }

export interface LecturaCampus {
  /** Nombre del curso como lo muestra el campus. */
  curso: string;
  ciclo: number | null;
  items: ItemCampus[];
  /** «Estado Academico» y parecidos: solo información, el estado lo decide la persona. */
  estado: FilaInfo[];
  /** Totales de categoría y del curso: solo información. */
  totales: FilaInfo[];
  ignorados: FilaDescartada[];
  /** Tiene algo, pero no se puede guardar tal cual (nota 0, fuera de 1 a 10, texto). */
  noImportables: FilaDescartada[];
}

export const MOTIVOS = {
  otraComision: 'Sin nota ni ponderación: suele ser de otra comisión',
  sinNota: 'Todavía sin nota en el campus',
  asistencia: 'La asistencia no se importa',
  oculto: 'Oculto en el campus',
} as const;

const MESES: Record<string, number> = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12 };

/** «6,3» → 6.3; null si no es un número. */
export function numeroConComa(s: string): number | null {
  const t = s.replace(/\s|%/g, '');
  if (!/^-?\d+(?:[.,]\d+)?$/.test(t)) return null;
  return Number(t.replace(',', '.'));
}

export const conComa = (n: number): string => String(Math.round(n * 100) / 100).replace('.', ',');

/** Una fecha en el nombre, como «(27-Ago-2026)». */
export function fechaEnNombre(nombre: string): string | undefined {
  const m = /\((\d{1,2})[-/ ]([a-záéíóú]{3,})\.?[-/ ](\d{4})\)/i.exec(nombre);
  if (!m) return undefined;
  const mes = MESES[normalizar(m[2]!).slice(0, 3)];
  if (!mes) return undefined;
  const f = `${m[3]}-${String(mes).padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  return esFechaValida(f) ? f : undefined;
}

/** Tipo de evaluación según el nombre. Ante la duda, «otra». */
export function tipoPorNombre(nombre: string): TipoEvaluacion {
  const n = normalizar(nombre);
  if (/recuperatorio|\brecup/.test(n)) return 'recuperatorio';
  if (/parcial|integrador/.test(n)) return 'parcial';
  if (/\btpi?\b|trabajo practico|\btp ?n?[°º]?\s*\d/.test(n)) return 'tp';
  return 'otra';
}

/** Saca un «- Comisión 3» del final, recorriendo de atrás para adelante (sin expresión regular que pueda tardar de más). */
function sinComision(s: string): string {
  const t = s.trimEnd();
  let i = t.length;
  while (i > 0 && esDigito(t[i - 1])) i--;
  const antes = t.slice(0, i).trimEnd();
  if (i === t.length || !/comisi[oó]n$/i.test(antes)) return s.trim();
  let r = antes.slice(0, -'comision'.length).trimEnd();
  if (r.endsWith('-') || r.endsWith('–')) r = r.slice(0, -1);
  return r.trim();
}

const esDigito = (c: string | undefined) => c !== undefined && c >= '0' && c <= '9';

/** El primer «número %» del texto (25 %, 12,5%), como /(\d+(?:[.,]\d+)?)\s*%/ pero sin retroceso. */
function numeroAntesDePorcentaje(s: string): string | null {
  for (let p = s.indexOf('%'); p >= 0; p = s.indexOf('%', p + 1)) {
    let fin = p;
    while (fin > 0 && /\s/.test(s[fin - 1]!)) fin--;
    let ini = fin;
    while (ini > 0 && esDigito(s[ini - 1])) ini--;
    if (ini === fin) continue;
    const sep = s[ini - 1];
    if ((sep === '.' || sep === ',') && esDigito(s[ini - 2])) {
      ini--;
      while (ini > 0 && esDigito(s[ini - 1])) ini--;
    }
    return s.slice(ini, fin);
  }
  return null;
}

const celdas = (tr: Nodo) => tr.hijos.filter((h): h is Nodo => typeof h !== 'string' && (h.tag === 'td' || h.tag === 'th'));
const columna = (cs: Nodo[], c: string) => cs.find(x => tieneClase(x, `column-${c}`));

function rango(s: string): { min: number; max: number } | null {
  const m = /^(-?\d+(?:[.,]\d+)?)\s*[–-]\s*(\d+(?:[.,]\d+)?)$/.exec(s.trim());
  return m ? { min: numeroConComa(m[1]!)!, max: numeroConComa(m[2]!)! } : null;
}

function nombreDelCurso(doc: Nodo): string {
  const titulo = textoDe(primero(doc, n => n.tag === 'title') ?? { tag: '', attrs: {}, hijos: [] });
  // «Usuario | Nombre del curso | CVFRVM»: lo que queda entre la primera y la última barra
  const partes = titulo.split('|');
  const curso = partes.slice(1, -1).join('|').trim();
  if (partes.length >= 3 && partes[0]!.trim() === 'Usuario' && curso) return curso;
  const h1 = primero(doc, n => n.tag === 'h1');
  return h1 ? textoDe(h1) : '';
}

export function leerCampus(html: string): LecturaCampus | null {
  const doc = parsearHtml(html);
  const tabla = primero(doc, n => n.tag === 'table' && tieneClase(n, 'user-grade'));
  if (!tabla) return null;
  const r: LecturaCampus = { curso: nombreDelCurso(doc), ciclo: null, items: [], estado: [], totales: [], ignorados: [], noImportables: [] };
  const categorias = new Map<string, string>();
  let raiz: string | null = null;

  for (const tr of buscar(tabla, n => n.tag === 'tr')) {
    const cs = celdas(tr);
    const nombreCelda = columna(cs, 'itemname');
    if (!nombreCelda || tieneClase(tr, 'spacer') || tieneClase(nombreCelda, 'header')) continue;
    const ids = clases(tr).flatMap(c => /^cat_(\d+)$/.exec(c)?.[1] ?? []);

    if (tieneClase(nombreCelda, 'category')) {
      const id = /^cat_(\d+)_/.exec(nombreCelda.attrs['id'] ?? '')?.[1] ?? ids.at(-1) ?? '';
      const caja = primero(nombreCelda, n => tieneClase(n, 'category-content')) ?? nombreCelda;
      const nombre = textoDe(caja);
      categorias.set(id, nombre);
      if (raiz === null) {
        raiz = id;
        if (!r.curso) r.curso = nombre;
      }
      continue;
    }

    const cabecera = primero(nombreCelda, n => tieneClase(n, 'gradeitemheader'));
    const nombre = cabecera ? textoDe(cabecera) : textoDe(nombreCelda);
    const etiqueta = primero(nombreCelda, n => tieneClase(n, 'text-uppercase'));
    const tipoCampus = normalizar(etiqueta ? textoDe(etiqueta) : '');
    const texto = (c: string) => { const x = columna(cs, c); return x ? textoDe(x) : ''; };
    const valor = texto('grade');
    const sinValor = valor === '' || valor === '-';
    const total = tieneClase(nombreCelda, 'baggt') || !!primero(nombreCelda, n => tieneClase(n, 'courseitem') || tieneClase(n, 'categoryitem'));

    if (total || tipoCampus === 'calificacion calculada') {
      if (sinValor) continue;
      (!total && /estado acad/i.test(normalizar(nombre)) ? r.estado : r.totales).push({ nombre, valor });
      continue;
    }
    if (tieneClase(tr, 'dimmed_text') || tieneClase(nombreCelda, 'dimmed_text')) { r.ignorados.push({ nombre, motivo: MOTIVOS.oculto }); continue; }
    if (tipoCampus === 'asistencia') { r.ignorados.push({ nombre, motivo: MOTIVOS.asistencia }); continue; }
    const peso = texto('weight');
    if (sinValor) {
      r.ignorados.push({ nombre, motivo: /vac[ií]o/i.test(peso) ? MOTIVOS.otraComision : MOTIVOS.sinNota });
      continue;
    }
    const bruto = numeroConComa(valor);
    if (bruto === null) {
      r.noImportables.push({ nombre, valor, motivo: `No se puede importar: «${valor}» no es una nota` });
      continue;
    }
    // Sobre 10: tal cual. Con otro rango, el porcentaje (o la proporción del rango)
    const escala = rango(texto('range'));
    let nota = bruto;
    if (escala && !(escala.min === 0 && escala.max === 10)) {
      const porcentaje = numeroConComa(texto('percentage'));
      nota = porcentaje !== null ? porcentaje / 10 : escala.max > escala.min ? ((bruto - escala.min) / (escala.max - escala.min)) * 10 : Number.NaN;
    }
    nota = Math.round(nota * 100) / 100;
    if (!(nota >= 1 && nota <= 10)) {
      r.noImportables.push({ nombre, valor, motivo: `No se puede importar: queda ${Number.isFinite(nota) ? conComa(nota) : valor} sobre 10 y Regu guarda notas de 1 a 10` });
      continue;
    }
    const categoriaId = ids.at(-1);
    const fecha = fechaEnNombre(nombre);
    const pesoNum = numeroAntesDePorcentaje(peso);
    const p = pesoNum ? numeroConComa(pesoNum) : null;
    const limpio = sinComision(nombre);
    r.items.push({
      categoria: categoriaId === undefined || categoriaId === raiz ? null : categorias.get(categoriaId) ?? null,
      nombre: limpio,
      tipo: tipoPorNombre(limpio),
      nota,
      ...(p !== null && p > 0 && p <= 100 ? { peso: p } : {}),
      ...(fecha ? { fecha } : {}),
    });
  }
  const anio = /\b(19\d{2}|2[01]\d{2})\b/.exec(r.curso);
  r.ciclo = anio ? Number(anio[1]) : null;
  return r;
}
