// Lo que un enlace necesita saber de la regla de la cátedra y de lo que ya tiene quien lo recibe. Ante la duda, quien
// recibe nunca ve «cumplís» antes que quien comparte.

import type { CondicionRegla, CriterioAprobacion, Cursada, Evaluacion, Id, ReglaCursada } from '../motor/tipos.ts';
import type { Compartido } from './enlace-notas.ts';
import { estructuraDeCatedra } from './estructura.ts';
import { aplica, cargada, NIVELES, reemplazaA } from './opciones.ts';
import { aplicarSistema } from './sistemas.ts';

/** Para saber si donde se recibe está «esa misma regla»: cambia si cambia algo con lo que se calcula. */
export function huella(r: ReglaCursada): string {
  const condicion = (c: CondicionRegla | undefined) => (c ? [c.cadaInstanciaMin ?? 0, c.promedioMin ?? 0, c.estricto ? 1 : 0, c.puntosMin ?? 0, c.partesAprobadasMin ?? 0] : 0);
  const texto = JSON.stringify([r.tipo, r.instancias, r.puntosTotal ?? 0, condicion(r.promocion), condicion(r.regular), r.partes?.map(p => [p.id, p.peso, p.min, p.componentes?.map(c => c.peso) ?? []]) ?? 0]);
  // FNV-1a: no es para seguridad, solo para comparar
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

/** «Más de 8» no se puede decir en un criterio: va como 8,01. */
export const sinEstricto = (nota: number, estricto: boolean | undefined) => (estricto ? Math.round((nota + 0.01) * 100) / 100 : nota);

/**
 * La regla de notas como criterio, para una lista. null si un criterio no puede decir lo mismo: le falta un nivel, o una
 * nota mínima propia por debajo de «cada nota» quedaría eximida (con un criterio lo está, con la regla no).
 */
export function criterioDeRegla(r: ReglaCursada, evaluaciones: Evaluacion[]): CriterioAprobacion | null {
  const { promocion, regular } = r;
  if (!promocion || !regular) return null;
  const condicion = (c: CondicionRegla) => ({
    ...(c.cadaInstanciaMin === undefined ? {} : { cadaInstanciaMin: sinEstricto(c.cadaInstanciaMin, c.estricto) }),
    ...(c.promedioMin === undefined ? {} : { promedioMin: sinEstricto(c.promedioMin, c.estricto) }),
  });
  const criterio = { promocion: condicion(promocion), regular: condicion(regular), ...(r.instancias ? { instancias: r.instancias } : {}) };
  const eximida = NIVELES.some(n => evaluaciones.some(e => !e.opcional && e.minimo !== undefined && aplica(e.frena, n) && e.minimo < (criterio[n].cadaInstanciaMin ?? 0)));
  return eximida ? null : criterio;
}

const mismoNombre = (nombre: string) => nombre.trim().toLowerCase();

/**
 * Las evaluaciones del enlace sobre las que ya había. `resto`: las que el enlace no nombra, con sus reglas. Los
 * recuperatorios nunca ocupan el lugar de una del enlace.
 */
export function juntar(actual: Cursada, enlace: Compartido, nuevoId: () => Id) {
  const nombres = new Set(enlace.evaluaciones.map(e => mismoNombre(e.nombre)));
  const antes = actual.evaluaciones ?? [];
  const esRecu = (e: Evaluacion) => e.tipo === 'recuperatorio';
  const coincide = (e: Evaluacion) => !esRecu(e) && nombres.has(mismoNombre(e.nombre));
  // Una vacía, sin fecha y que el enlace no nombra no guarda nada: sobra
  const suyas = antes.filter(e => cargada(e) || e.fecha || e.reemplazaA || coincide(e) || antes.some(o => o.reemplazaA === e.id));
  // De las que coinciden valen las reglas del enlace, no las propias
  const tieneDelOtroTipo = (e: Evaluacion) => coincide(e) && suyas.some(o => o.reemplazaA === e.id)
    && !enlace.evaluaciones.some(x => mismoNombre(x.nombre) === mismoNombre(e.nombre) && !x.conceptual === !e.conceptual);
  // Si cambiar cómo se califica soltaría a su recuperatorio, queda aparte
  const candidatas = suyas.filter(e => !esRecu(e) && !tieneDelOtroTipo(e)).map(e => {
    if (!coincide(e)) return e;
    const { minimo: _, frena: __, ...resto } = e;
    return resto;
  });
  const sistema = { id: '', nombre: '', evaluaciones: enlace.evaluaciones, partes: enlace.partes, criterio: enlace.criterio ?? { promocion: {}, regular: {} } };
  const r = aplicarSistema({ ...actual, evaluaciones: candidatas }, sistema, nuevoId);
  const n = enlace.evaluaciones.length;
  // Las que no coincidieron recuperan sus reglas tal como estaban
  const resto = [...r.evaluaciones.slice(n), ...suyas.filter(e => !esRecu(e) && tieneDelOtroTipo(e))].map(e => {
    const { parte: _, peso: __, ...propia } = suyas.find(o => o.id === e.id)!;
    return propia;
  });
  const delEnlace = r.evaluaciones.slice(0, n);
  const recus = suyas.filter(esRecu).map(({ parte: _, peso: __, ...e }) => {
    const parte = delEnlace.find(o => o.id === e.reemplazaA)?.parte;
    return parte ? { ...e, parte } : e;
  });
  return { estructura: r.estructura, criterio: r.criterio, delEnlace, resto: [...resto, ...recus] };
}

/** Las que ya había y en una lista cuentan como una nota más. */
export const sumanNota = (resto: Evaluacion[]) => resto.filter(e => !e.conceptual && !e.opcional && !reemplazaA(e, resto));

/**
 * «¿Cuántas notas se toman?» con las que ya había: cada obligatoria con número suma una. Con cualquiera con número de
 * más (también opcional, que puede subir el promedio), nunca se piden menos que las del enlace: mientras falte una de
 * ellas, no se llega a «cumplís».
 */
export function instanciasCon(pide: number, delEnlace: Evaluacion[], resto: Evaluacion[]): number {
  const deMas = resto.some(e => !e.conceptual && !reemplazaA(e, resto));
  return deMas ? Math.min(60, Math.max(pide, sumanNota(delEnlace).length) + sumanNota(resto).length) : pide;
}

/** La huella la puede calcular cualquiera: que las partes sean justo las de la regla se revisa aparte. */
function sonLasDeLaRegla(enlace: Compartido, regla: ReglaCursada): boolean {
  if (regla.tipo === 'puntos') return enlace.partes.every(p => p.catedra === 'puntos');
  const n = estructuraDeCatedra(regla)?.estructura.partes.length;
  return enlace.partes.length === n && enlace.partes.every(p => typeof p.catedra === 'number' && p.catedra < n);
}

/** Por qué ese enlace no se puede usar acá, o null. `regla`: la de esta materia, solo si es la del enlace. */
export function motivo(enlace: Compartido, regla: ReglaCursada | undefined, actual: Cursada): string | null {
  if (!enlace.soloRegla) return null;
  if (!regla || huella(regla) !== enlace.soloRegla) return `Se calcula con la regla de la cátedra de ${enlace.nombre}, que esta materia no tiene.`;
  if (enlace.partes.length) return sonLasDeLaRegla(enlace, regla) ? null : 'Este enlace nombra partes que la regla de la cátedra no tiene.';
  if (!regla.instancias) return null;
  let n = 0;
  const { delEnlace, resto } = juntar(actual, enlace, () => `m${++n}`);
  if (instanciasCon(regla.instancias, delEnlace, resto) === regla.instancias) return null;
  const contarian = resto.filter(e => !e.conceptual && !reemplazaA(e, resto));
  return contarian.length ? `La regla de la cátedra cuenta ${regla.instancias} notas, y las que ya tenés (${contarian.map(e => `«${e.nombre}»`).join(', ')}) entrarían en esa cuenta.` : null;
}
