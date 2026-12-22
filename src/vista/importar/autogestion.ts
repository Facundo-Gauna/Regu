// Autogestión: el texto copiado de «Exámenes» (Fecha | Materia | Nota) y de «Materias cursando» (tarjetas por materia).
// Se acepta con tabulaciones (copiar la tabla) o con un valor por renglón (copiar en el celular).

import { esFechaValida } from '../../motor/fechas.ts';
import type { FilaDescartada } from './campus.ts';

export interface FinalLeido {
  materia: string;
  fecha: string;
  nota: number;
  /** Desde 6 aprobado; si no, insuficiente. Siempre a confirmar: autogestión no dice si fue un ausente. */
  resultado: 'aprobado' | 'insuficiente';
}

export interface MateriaCursando {
  materia: string;
  plan: number | null;
  ciclo: number;
  /** Lo que figura en «Notas», tal cual: solo información (todavía no se sabe cómo se ve una nota ahí). */
  notas: string[];
}

const renglones = (texto: string) => texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

const RE_FECHA = /^(\d{2})-(\d{2})-(\d{4})$/;
const RE_NOTA = /^(\d{1,3})(?:[.,](\d+))?\s*(?:\([^)]*\))?$/;
const RE_INICIO_NOTA = /^\d{1,3}(?:[.,]\d+)?(?=\(|$)/;

/**
 * Una fila entera en un renglón: «fecha materia nota (en letras)», con la materia más corta posible. Es lo que hacía
 * /^(fecha)\s+(.+?)\s+(\d{1,3}(?:[.,]\d+)?\s*\([^)]*\))$/, recorriendo palabras para no tardar de más con muchos espacios.
 */
function partirFila(l: string): [string, string, string] | null {
  if (!l.endsWith(')')) return null;
  const palabras = [...l.matchAll(/\S+/g)];
  const fecha = palabras[0];
  if (palabras.length < 3 || fecha?.index !== 0 || !RE_FECHA.test(fecha[0])) return null;
  // Entre el paréntesis de la nota y el final no puede haber otro «)»
  const otroCierre = l.lastIndexOf(')', l.length - 2);
  for (let k = 2; k < palabras.length; k++) {
    const p = palabras[k]!;
    if (p.index <= otroCierre) continue;
    const numero = RE_INICIO_NOTA.exec(p[0]);
    if (!numero) continue;
    const abre = numero[0].length < p[0].length ? p.index + numero[0].length : palabras[k + 1]?.index;
    if (abre === undefined || l[abre] !== '(') continue;
    const anterior = palabras[k - 1]!;
    return [fecha[0], l.slice(palabras[1]!.index, anterior.index + anterior[0].length), l.slice(p.index)];
  }
  return null;
}

export function leerExamenes(texto: string): { finales: FinalLeido[]; noImportables: FilaDescartada[] } {
  const piezas = renglones(texto).flatMap(l => {
    const fila = partirFila(l);
    return fila ?? l.split('\t').map(x => x.trim()).filter(Boolean);
  });
  const finales: FinalLeido[] = [];
  const noImportables: FilaDescartada[] = [];
  for (let i = 0; i < piezas.length; i++) {
    const f = RE_FECHA.exec(piezas[i]!);
    const materia = piezas[i + 1];
    if (!f || !materia || RE_FECHA.test(materia)) continue;
    const valor = piezas[i + 2] ?? '';
    const nombre = `${materia} (${piezas[i]})`;
    const n = RE_NOTA.exec(valor);
    i += n || (valor && !RE_FECHA.test(valor)) ? 2 : 1;
    const fecha = `${f[3]}-${f[2]}-${f[1]}`;
    if (!n) {
      noImportables.push({ nombre, valor, motivo: valor ? `No se puede importar: «${valor}» no es una nota` : 'No se puede importar: falta la nota' });
      continue;
    }
    if (!esFechaValida(fecha)) {
      noImportables.push({ nombre, valor, motivo: 'No se puede importar: la fecha no existe' });
      continue;
    }
    const nota = Number(n[1]);
    if (n[2] !== undefined && Number(n[2]) !== 0) {
      noImportables.push({ nombre, valor, motivo: 'No se puede importar: la nota de un final es un número entero' });
      continue;
    }
    if (nota < 1 || nota > 10) {
      noImportables.push({ nombre, valor, motivo: `No se puede importar: nota ${nota} y Regu guarda notas de 1 a 10` });
      continue;
    }
    finales.push({ materia, fecha, nota, resultado: nota >= 6 ? 'aprobado' : 'insuficiente' });
  }
  return { finales, noImportables };
}

const RE_RESTO_PLAN = /^Plan:\s*(\d{4})\s*[-–]\s*A[ñn]o\s+Cursado:\s*(\d{4})\s*$/i;

/** «Materia Plan: 2023 - Año Cursado: 2026»: [materia (puede faltar), plan, año]. Solo puede calzar el último «Plan:». */
function leerPlan(l: string): [string, string, string] | null {
  const ultimo = [...l.matchAll(/Plan:/gi)].at(-1);
  const resto = ultimo ? RE_RESTO_PLAN.exec(l.slice(ultimo.index)) : null;
  return ultimo && resto ? [l.slice(0, ultimo.index).trimEnd(), resto[1]!, resto[2]!] : null;
}
const RE_SECCION = /^(Notas|Faltas)\b\s*\d*$/i;
const SIN_DATOS = /^No hay datos disponibles\.?$/i;

export function leerCursando(texto: string): { materias: MateriaCursando[] } {
  const ls = renglones(texto.replace(/\t/g, ' '));
  const planes = new Map<number, [string, string, string]>();
  const nombres = new Set<number>();
  ls.forEach((l, i) => {
    const m = leerPlan(l);
    if (!m) return;
    planes.set(i, m);
    if (!m[0]) nombres.add(i - 1);
  });
  const materias: MateriaCursando[] = [];
  let actual: MateriaCursando | null = null;
  let seccion: 'notas' | 'faltas' | null = null;
  ls.forEach((l, i) => {
    const plan = planes.get(i);
    if (plan) {
      const materia = plan[0] || ls[i - 1] || '';
      actual = materia ? { materia, plan: Number(plan[1]), ciclo: Number(plan[2]), notas: [] } : null;
      if (actual) materias.push(actual);
      seccion = null;
      return;
    }
    if (nombres.has(i) || !actual) return;
    const s = RE_SECCION.exec(l);
    if (s) { seccion = s[1]!.toLowerCase() as 'notas' | 'faltas'; return; }
    if (/^\d+$/.test(l) || SIN_DATOS.test(l)) return;
    if (seccion === 'notas') (actual as MateriaCursando).notas.push(l);
  });
  return { materias };
}
