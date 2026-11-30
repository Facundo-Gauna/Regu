// Coherencia de fechas con las correlativas: ¿lo que cargó el usuario pudo pasar en ese orden?
//
// Reconstruye el estado de las correlativas en el momento de cada hecho (empezar una cursada, aprobar) y usa las mismas
// reglas que «¿puedo cursar?» y «¿puedo rendir?», con sus excepciones reglamentarias. Solo avisa: el usuario puede
// guardar igual (equivalencias, planes viejos o datos del plan que hay que verificar).

import { calcularEstado, crearContexto, puedeCursar, puedeRendir } from '../motor/index.ts';
import type { Calendario, Cursada, DatosMateriaUsuario, DatosUsuario, Falta, Fecha, Id, Plan } from '../motor/index.ts';
import { formatear } from '../motor/fechas.ts';
import { NOMBRE_PERIODO } from './periodo.ts';

export interface Incoherencia {
  materiaId: Id;
  nombre: string;
  texto: string;
}

const ORDEN: Record<Cursada['cuatrimestre'], number> = { '1C': 0, anual: 1, '2C': 2 };
const antes = (a: Cursada, b: Cursada) => a.ciclo - b.ciclo || ORDEN[a.cuatrimestre] - ORDEN[b.cuatrimestre];

/** Día en que empieza una cursada: el del calendario, o una fecha aproximada si el calendario no trae ese año. */
function inicioDe(calendario: Calendario, c: Cursada): Fecha {
  const buscado = c.cuatrimestre === 'anual' ? '1C' : c.cuatrimestre;
  const q = calendario.cuatrimestres.find(x => x.ciclo === c.ciclo && x.cuatrimestre === buscado);
  return q?.inicio ?? `${c.ciclo}-${buscado === '2C' ? '08' : '03'}-01`;
}

function conMateria(u: DatosUsuario, d: DatosMateriaUsuario): DatosUsuario {
  return { ...u, materias: [...u.materias.filter(m => m.materiaId !== d.materiaId), d] };
}

function textoFaltas(faltan: Falta[]): string {
  const partes = faltan.map(f => `${f.nombre} todavía no estaba ${f.requerido === 'aprobada' ? 'aprobada' : f.requerido === 'regular' ? 'regular' : 'cumplido'}`);
  return partes.length === 1 ? partes[0]! : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)!}`;
}

function periodo(c: Cursada): string {
  return c.cuatrimestre === 'anual' ? `la cursada anual ${c.ciclo}` : `el ${NOMBRE_PERIODO[c.cuatrimestre]} ${c.ciclo}`;
}

function revisarMateria(plan: Plan, calendario: Calendario, u: DatosUsuario, d: DatosMateriaUsuario): string[] {
  if (d.correccion) return []; // corregida a mano: el usuario ya decidió
  const textos: string[] = [];

  // Cada cursada: las correlativas para cursar, al día en que empezó
  for (const c of d.cursadas) {
    const inicio = inicioDe(calendario, c);
    const previa: DatosMateriaUsuario = { materiaId: d.materiaId, cursadas: d.cursadas.filter(x => antes(x, c) < 0), finales: d.finales.filter(f => f.fecha < inicio) };
    const r = puedeCursar(crearContexto(plan, calendario, conMateria(u, previa), inicio), d.materiaId);
    if (!r.puede && r.faltan.length) textos.push(`Para cursarla en ${periodo(c)}, ${textoFaltas(r.faltan)}.`);
  }

  // La aprobación (menos las equivalencias): las correlativas para rendir, al día en que se aprobó
  const info = calcularEstado(d.materiaId, d, '9999-12-31', 9999);
  const ultima = [...d.cursadas].sort(antes).at(-1);
  if (info.estado === 'aprobada' && info.forma !== 'equivalencia' && info.fechaAprobacion && ultima) {
    const f = info.fechaAprobacion;
    const regularHasta: Cursada = { ...ultima, resultado: 'regular', fechaResultado: ultima.fechaResultado && ultima.fechaResultado < f ? ultima.fechaResultado : f };
    const previa: DatosMateriaUsuario = {
      materiaId: d.materiaId,
      cursadas: [...d.cursadas.filter(x => x !== ultima), regularHasta],
      finales: d.finales.filter(x => x.fecha < f && x.resultado !== 'aprobado'),
    };
    const r = puedeRendir(crearContexto(plan, calendario, conMateria(u, previa), f), d.materiaId);
    if (!r.puede && r.faltan.length) textos.push(`Para aprobarla el ${formatear(f)}, ${textoFaltas(r.faltan)}.`);
  }
  return textos;
}

/**
 * Avisos de fechas que no cierran con las correlativas, para la materia que se cambió y para las que dependen de ella
 * (cambiar Análisis 1 puede dejar sin sentido una cursada ya cargada de Análisis 2).
 */
export function validarCoherencia(plan: Plan, calendario: Calendario, usuario: DatosUsuario, materiaId: Id): Incoherencia[] {
  const items = [...plan.materias, ...plan.electivas];
  const dependen = items.filter(m => {
    const c = m.correlativas;
    return c.cursar.regularizadas.includes(materiaId) || c.cursar.aprobadas.includes(materiaId) || (Array.isArray(c.rendir.aprobadas) && c.rendir.aprobadas.includes(materiaId));
  });
  const out: Incoherencia[] = [];
  for (const id of [materiaId, ...dependen.map(m => m.id).filter(id => id !== materiaId)]) {
    const d = usuario.materias.find(m => m.materiaId === id);
    if (!d) continue;
    const nombre = items.find(m => m.id === id)?.nombre ?? id;
    for (const texto of revisarMateria(plan, calendario, usuario, d)) out.push({ materiaId: id, nombre, texto });
  }
  return out;
}
