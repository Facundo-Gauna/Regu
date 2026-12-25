// Lo que se ve de una cursada (total y veredicto) y «qué nota necesito» en lo que falta. Lo usan la materia y el editor,
// así los dos dicen lo mismo. No promete resultados.

import type { CondicionNotas, Cursada, Id, ReglaCursada } from '../motor/tipos.ts';
import { calcular, type CalculoEstructura, type ItemParte, type ParteCalculada } from './estructura.ts';
import { formatearNota, reglaEnCursada, seguimientoCursada, veredictoCriterio, type ReglaEnCursada, type ResultadoNivel, type Seguimiento } from './seguimiento.ts';

type CursadaNotas = Pick<Cursada, 'evaluaciones' | 'umbrales' | 'estructura' | 'criterio'>;

export interface ResumenCursada {
  s: Seguimiento;
  rc: ReglaEnCursada | null;
  /** Solo con estructura; con la de la cátedra trae el veredicto de la regla. */
  calculo: CalculoEstructura | null;
  total: number | null;
  veredicto: { promocion?: ResultadoNivel; regular?: ResultadoNivel } | null;
}

export function resumenCursada(cursada: CursadaNotas, regla?: ReglaCursada, materiaId?: Id): ResumenCursada {
  const s = seguimientoCursada(cursada, regla, materiaId);
  const rc = regla ? reglaEnCursada(cursada, regla) : null;
  const deRegla = rc?.modo === 'calcula' ? { promocion: rc.promocion, regular: rc.regular } : null;
  if (cursada.estructura) {
    const propio = calcular(cursada, s.umbrales, cursada.criterio);
    // Con la estructura de la cátedra, el veredicto es el de la regla: no se muestran dos distintos
    const calculo = deRegla?.promocion && deRegla.regular ? { ...propio, promocion: deRegla.promocion, regular: deRegla.regular } : propio;
    return { s, rc, calculo, total: calculo.total, veredicto: { promocion: calculo.promocion, regular: calculo.regular } };
  }
  const veredicto = cursada.criterio ? veredictoCriterio(s, cursada.criterio) : deRegla;
  return { s, rc, calculo: null, total: s.promedio, veredicto };
}

// ---------- Qué nota necesito ----------

export type Necesaria = number | 'alcanza' | 'no-alcanza';
export interface Necesarias {
  promocion?: Necesaria;
  regular?: Necesaria;
}

const EPS = 1e-9;
const NIVELES = ['promocion', 'regular'] as const;

/** La nota que hace falta, dadas las exigencias: la mayor manda. */
function necesaria(exigencias: number[]): Necesaria {
  const x = Math.max(...exigencias);
  if (x > 10 + EPS) return 'no-alcanza';
  return x <= 1 + EPS ? 'alcanza' : Math.ceil((x - EPS) * 100) / 100;
}

/** La misma nota en lo que falta para que un promedio con ese peso cargado llegue a `min`. */
const paraPromedio = (min: number, suma: number, cargado: number, falta: number) => (min * (cargado + falta) - suma) / falta;

function sumaDe(items: ItemParte[]) {
  const cargados = items.filter(i => i.nota !== null);
  return { suma: cargados.reduce((s, i) => s + i.fraccion * i.nota!, 0), peso: cargados.reduce((s, i) => s + i.fraccion, 0) };
}

/** Con partes: el mayor entre cada nota, el promedio de la materia y el mínimo de su parte. */
function conPartes(calculo: CalculoEstructura, condiciones: Partial<Record<keyof Necesarias, CondicionNotas>>): Map<Id, Necesarias> {
  const r = new Map<Id, Necesarias>();
  if (calculo.partes.some(p => p.aviso)) return r;
  let suma = 0;
  let peso = 0;
  for (const p of calculo.partes) {
    const parcial = sumaDe(p.items);
    suma += p.fraccion * parcial.suma;
    peso += p.fraccion * parcial.peso;
  }
  const minimoDeParte = (p: ParteCalculada) => {
    const parcial = sumaDe(p.items);
    const falta = 1 - parcial.peso;
    return calculo.minimoParte > 0 && falta > EPS ? paraPromedio(calculo.minimoParte, parcial.suma, parcial.peso, falta) : 0;
  };
  // Si una parte ya no puede llegar a su mínimo, no alcanza aunque las demás sí
  const imposible = calculo.partes.some(p => p.items.some(i => i.nota === null) && minimoDeParte(p) > 10 + EPS);
  for (const p of calculo.partes) {
    for (const i of p.items.filter(x => x.nota === null)) {
      const necesarias: Necesarias = {};
      for (const nivel of NIVELES) {
        const c = condiciones[nivel];
        if (!c || c.estricto) continue;
        const promedio = c.promedioMin === undefined ? 0 : paraPromedio(c.promedioMin, suma, peso, 1 - peso);
        necesarias[nivel] = imposible || calculo[nivel].estado === 'no-cumple' ? 'no-alcanza' : necesaria([c.cadaInstanciaMin ?? 0, promedio, minimoDeParte(p)]);
      }
      r.set(i.evaluacion.id, necesarias);
    }
  }
  return r;
}

/** Sin partes: todas valen igual, y pueden faltar más notas que las cargadas (`instancias`). */
function enLista(s: Seguimiento, condiciones: Partial<Record<keyof Necesarias, CondicionNotas>>, instancias: number): Map<Id, Necesarias> {
  const ids = new Set(s.filas.map(f => f.evaluacion.id));
  // Un recuperatorio ocupa el lugar de la que reemplaza
  const items = s.filas
    .filter(({ evaluacion: e }) => !(e.tipo === 'recuperatorio' && e.reemplazaA && e.reemplazaA !== e.id && ids.has(e.reemplazaA)))
    .map(f => ({ id: f.evaluacion.id, nota: f.reemplazadaPor ? f.reemplazadaPor.nota : f.evaluacion.nota }));
  const notas = items.flatMap(i => (i.nota === null ? [] : [i.nota]));
  // Con todas las que se toman ya cargadas el veredicto está dado: una de más no lo contradice
  if (instancias > 0 && notas.length >= instancias) return new Map();
  const falta = Math.max(instancias, items.length) - notas.length;
  const suma = notas.reduce((a, n) => a + n, 0);
  const r = new Map<Id, Necesarias>();
  for (const item of items.filter(i => i.nota === null)) {
    const necesarias: Necesarias = {};
    for (const nivel of NIVELES) {
      const c = condiciones[nivel];
      if (!c || c.estricto) continue;
      const cada = c.cadaInstanciaMin ?? 0;
      const promedio = c.promedioMin === undefined ? 0 : paraPromedio(c.promedioMin, suma, notas.length, falta);
      necesarias[nivel] = notas.some(n => n < cada - EPS) ? 'no-alcanza' : necesaria([cada, promedio]);
    }
    r.set(item.id, necesarias);
  }
  return r;
}

/** Por evaluación sin nota: qué hace falta en cada nivel. Vacío si no se puede decir sin suponer. */
export function notasNecesarias(cursada: CursadaNotas, regla?: ReglaCursada, materiaId?: Id): Map<Id, Necesarias> {
  const { s, rc, calculo } = resumenCursada(cursada, regla, materiaId);
  const porCatedra = rc?.modo === 'calcula' && (regla?.tipo === 'puntos' || regla?.tipo === 'partes');
  if (!s.criterio || porCatedra) return new Map();
  return calculo ? conPartes(calculo, s.criterio) : enLista(s, s.criterio, s.criterio.instancias ?? 0);
}

function frase(n: Necesaria): string {
  if (n === 'alcanza') return 'con lo cargado ya alcanza';
  return n === 'no-alcanza' ? 'ya no alcanza' : `${formatearNota(n)} o más`;
}

/** «Para promocionar, 8 o más · para regularizar, 5 o más». */
export function textoNecesarias(n: Necesarias | undefined): string | null {
  const partes = [
    ...(n?.promocion === undefined ? [] : [`para promocionar, ${frase(n.promocion)}`]),
    ...(n?.regular === undefined ? [] : [`para regularizar, ${frase(n.regular)}`]),
  ];
  const texto = partes.join(' · ');
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : null;
}
