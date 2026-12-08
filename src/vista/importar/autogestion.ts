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
const RE_FILA = /^(\d{2}-\d{2}-\d{4})\s+(.+?)\s+(\d{1,3}(?:[.,]\d+)?\s*\([^)]*\))$/;

export function leerExamenes(texto: string): { finales: FinalLeido[]; noImportables: FilaDescartada[] } {
  const piezas = renglones(texto).flatMap(l => {
    const fila = RE_FILA.exec(l);
    return fila ? [fila[1]!, fila[2]!, fila[3]!] : l.split('\t').map(x => x.trim()).filter(Boolean);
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

const RE_PLAN = /^(.*?)\s*Plan:\s*(\d{4})\s*[-–]\s*A[ñn]o\s+Cursado:\s*(\d{4})\s*$/i;
const RE_SECCION = /^(Notas|Faltas)\b\s*\d*$/i;
const SIN_DATOS = /^No hay datos disponibles\.?$/i;

export function leerCursando(texto: string): { materias: MateriaCursando[] } {
  const ls = renglones(texto.replace(/\t/g, ' '));
  const planes = new Map<number, RegExpExecArray>();
  const nombres = new Set<number>();
  ls.forEach((l, i) => {
    const m = RE_PLAN.exec(l);
    if (!m) return;
    planes.set(i, m);
    if (!m[1]) nombres.add(i - 1);
  });
  const materias: MateriaCursando[] = [];
  let actual: MateriaCursando | null = null;
  let seccion: 'notas' | 'faltas' | null = null;
  ls.forEach((l, i) => {
    const plan = planes.get(i);
    if (plan) {
      const materia = plan[1] || ls[i - 1] || '';
      actual = materia ? { materia, plan: Number(plan[2]), ciclo: Number(plan[3]), notas: [] } : null;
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
