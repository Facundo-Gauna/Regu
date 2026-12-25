// Lo que se ve de una cursada (total y veredicto) y «qué nota necesito» en lo que falta. Lo usan la materia y el editor,
// así los dos dicen lo mismo. No promete resultados.

import type { CondicionNotas, Cursada, Evaluacion, Id, ReglaCursada } from '../motor/tipos.ts';
import { aplica, efectivas, exigencias, faltaCargar, NIVELES, opcionalesVacias, PARTE_PUNTOS, textoConteo, usaOpciones, type Conteo, type Nivel } from './opciones.ts';
import { calcular, type CalculoEstructura, type ItemParte, type ParteCalculada } from './estructura.ts';
import { conteoDe, formatearNota, reglaEnCursada, seguimientoCursada, veredictoCriterio, type ReglaEnCursada, type ResultadoNivel, type Seguimiento } from './seguimiento.ts';

export { textoConteo };

type CursadaNotas = Pick<Cursada, 'evaluaciones' | 'umbrales' | 'estructura' | 'criterio'>;

export interface ResumenCursada {
  s: Seguimiento;
  rc: ReglaEnCursada | null;
  /** Solo con estructura; con la de la cátedra trae el veredicto de la regla. */
  calculo: CalculoEstructura | null;
  total: number | null;
  veredicto: { promocion?: ResultadoNivel; regular?: ResultadoNivel } | null;
  /** Por evaluación: si cuenta en el promedio y, si no, por qué (`textoConteo`). */
  conteo: Map<Id, Conteo>;
}

export function resumenCursada(cursada: CursadaNotas, regla?: ReglaCursada, materiaId?: Id): ResumenCursada {
  const s = seguimientoCursada(cursada, regla, materiaId);
  const rc = regla ? reglaEnCursada(cursada, regla) : null;
  const deRegla = rc?.modo === 'calcula' ? { promocion: rc.promocion, regular: rc.regular } : null;
  if (cursada.estructura) {
    // La regla de la cátedra cuenta todas las notas: «cuentan las mejores» no la puede aflojar
    const c = deRegla ? { ...cursada, estructura: { ...cursada.estructura, partes: cursada.estructura.partes.map(({ mejores: _, ...p }) => p) } } : cursada;
    const propio = calcular(c, s.umbrales, cursada.criterio, { catedra: !!deRegla });
    // Con la estructura de la cátedra, el veredicto es el de la regla: no se muestran dos distintos
    const calculo = deRegla?.promocion && deRegla.regular ? { ...propio, promocion: deRegla.promocion, regular: deRegla.regular } : propio;
    return { s, rc, calculo, total: calculo.total, veredicto: { promocion: calculo.promocion, regular: calculo.regular }, conteo: conteoDe(c) };
  }
  const veredicto = (cursada.criterio ? veredictoCriterio(s, cursada.criterio) : deRegla) ?? loQueNoAlcanza(cursada.evaluaciones ?? []);
  return { s, rc, calculo: null, total: s.promedio, veredicto, conteo: conteoDe(cursada) };
}

/** Sin saber cómo se aprueba no se puede decir que alcanza, pero sí que algo desaprobado no alcanza. */
function loQueNoAlcanza(evaluaciones: Evaluacion[]): ResumenCursada['veredicto'] {
  const r: NonNullable<ResumenCursada['veredicto']> = {};
  for (const nivel of NIVELES) {
    const { fallan } = exigencias(evaluaciones, nivel);
    if (fallan.length) r[nivel] = { estado: 'no-cumple', detalles: fallan };
  }
  return r.promocion ? r : null;
}

// ---------- Qué nota necesito ----------

/** 'aprobada': es de aprobado o desaprobado y tiene que quedar aprobada. */
export type Necesaria = number | 'alcanza' | 'no-alcanza' | 'aprobada';
export interface Necesarias {
  promocion?: Necesaria;
  regular?: Necesaria;
}

const EPS = 1e-9;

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
  if (usaOpciones(cursada)) return buscando(cursada, regla, materiaId);
  const { s, rc, calculo } = resumenCursada(cursada, regla, materiaId);
  const porCatedra = rc?.modo === 'calcula' && (regla?.tipo === 'puntos' || regla?.tipo === 'partes');
  if (!s.criterio || porCatedra) return new Map();
  return calculo ? conPartes(calculo, s.criterio) : enLista(s, s.criterio, s.criterio.instancias ?? 0);
}

/**
 * Con las opciones nuevas: la menor nota que, puesta en todo lo que falta (con las conceptuales aprobadas), hace que el
 * mismo cálculo dé «cumple». Así nunca contradice al veredicto.
 */
function buscando(cursada: CursadaNotas, regla: ReglaCursada | undefined, materiaId?: Id): Map<Id, Necesarias> {
  const { s, rc, calculo, veredicto } = resumenCursada(cursada, regla, materiaId);
  const evaluaciones = cursada.evaluaciones ?? [];
  const todas = efectivas(evaluaciones);
  const pendientes = todas.filter(x => !x.e.opcional && faltaCargar(x));
  const r = new Map<Id, Necesarias>();
  for (const { e } of pendientes.filter(x => x.e.conceptual)) {
    const necesarias: Necesarias = {};
    for (const nivel of NIVELES) if (aplica(e.frena, nivel)) necesarias[nivel] = veredicto?.[nivel]?.estado === 'no-cumple' ? 'no-alcanza' : 'aprobada';
    r.set(e.id, necesarias);
  }
  const porCatedra = rc?.modo === 'calcula' && (regla?.tipo === 'puntos' || regla?.tipo === 'partes');
  const criterio = s.criterio;
  if ((!criterio && !porCatedra) || calculo?.partes.some(p => p.aviso)) return r;

  // En una lista se toman `instancias` notas; sin saberlo, las que están
  const obligatorias = todas.filter(x => !x.e.conceptual && !x.e.opcional);
  const instancias = calculo ? 0 : (criterio?.instancias ?? obligatorias.length);
  const cargadas = obligatorias.filter(x => x.nota !== null).length;
  const yaEstanTodas = !calculo && instancias > 0 && cargadas >= instancias;
  const sinParte = new Set(calculo?.sinParte.map(e => e.id));
  const conNota = pendientes.filter(x => !x.e.conceptual && (x.e.minimo !== undefined || (!yaEstanTodas && !sinParte.has(x.e.id))));
  // Con una regla por puntos o partes no se dice qué falta en lo obligatorio; sí lo que una opcional puede salvar
  if (porCatedra && conNota.length) return r;
  const vacias = opcionalesVacias(evaluaciones).filter(e => !sinParte.has(e.id));
  if (!conNota.length && !vacias.length) return r;

  const aLlenar = new Set(conNota.map(x => x.e.id));
  const completa = (nota: number, conOpcionales: boolean): CursadaNotas => {
    const lista = evaluaciones.map(e => (aLlenar.has(e.id) || (conOpcionales && vacias.includes(e)) ? { ...e, nota } : pendientes.some(x => x.e === e && x.e.conceptual) ? { ...e, resultado: 'aprobado' as const } : e));
    const extra = (id: string, mas: Partial<Evaluacion> = {}) => lista.push({ id, nombre: id, tipo: 'otra', nota, ...mas });
    // Lo que todavía no está en la lista: las instancias que faltan, las partes vacías y los puntos sin repartir
    for (let i = cargadas + conNota.length; i < instancias; i++) extra(`falta-${i}`);
    for (const p of porCatedra ? [] : (cursada.estructura?.partes ?? [])) {
      const suyas = evaluaciones.filter(e => e.parte === p.id);
      const puntos = suyas.reduce((a, e) => a + (e.opcional ? 0 : (e.peso ?? 0)), 0);
      if (!suyas.length) extra(`falta-${p.id}`, { parte: p.id, ...(p.id === PARTE_PUNTOS ? { peso: 100 } : {}) });
      else if (p.id === PARTE_PUNTOS && puntos > 0 && puntos < 100 - EPS) extra(`falta-${p.id}`, { parte: p.id, peso: 100 - puntos });
    }
    return { ...cursada, evaluaciones: lista };
  };
  // El total de instancias va en lo que se usa para calcular, sin convertir la regla en un criterio propio
  const reglaConTotal = regla && !cursada.criterio && !calculo ? { ...regla, instancias } : regla;
  const calculado = new Map<string, ResumenCursada['veredicto']>();
  const estado = (nota: number, nivel: Nivel, conOpcionales: boolean) => {
    const clave = `${nota} ${conOpcionales}`;
    let v = calculado.get(clave);
    if (v === undefined) {
      const c = completa(nota, conOpcionales);
      v = resumenCursada(cursada.criterio && !calculo ? { ...c, criterio: { ...cursada.criterio, instancias } } : c, reglaConTotal, materiaId).veredicto;
      calculado.set(clave, v);
    }
    return v?.[nivel]?.estado;
  };

  /** La menor nota desde la que todo lo mayor también cumple, sabiendo que con 10 cumple. */
  const menor = (nivel: Nivel, conOpcionales: boolean): Necesaria => {
    let desde = 100;
    let hasta = 1000;
    // Con «mejores» y un mínimo propio, subir puede desplazar a una eximida de «cada nota»: justo debajo de esa nota se
    // decide de qué lado buscar. Debajo, lo que cumple es un solo tramo; desde ahí, más nota nunca empeora
    const cada = criterio?.[nivel].cadaInstanciaMin;
    const corte = cada === undefined ? 100 : Math.min(1000, Math.ceil(cada * 100 - 1e-6));
    if (corte > 100) {
      if (estado((corte - 1) / 100, nivel, conOpcionales) === 'cumple') hasta = corte - 1;
      else desde = corte;
    }
    while (desde < hasta) {
      const m = Math.floor((desde + hasta) / 2);
      if (estado(m / 100, nivel, conOpcionales) === 'cumple') hasta = m;
      else desde = m + 1;
    }
    return desde === 100 ? 'alcanza' : desde / 100;
  };

  const niveles = porCatedra ? NIVELES.filter(n => veredicto?.[n]?.estado === 'pendiente') : NIVELES.filter(n => !criterio![n].estricto);
  const necesarias: Necesarias = {};
  const deOpcional: Necesarias = {};
  for (const nivel of niveles) {
    let diez = estado(10, nivel, false);
    // Si lo obligatorio solo no llega, se busca la misma nota también en las opcionales
    const conOpcionales = diez !== 'cumple' && vacias.length > 0;
    if (conOpcionales) diez = estado(10, nivel, true);
    if (diez === 'no-cumple') {
      necesarias[nivel] = 'no-alcanza';
      if (conOpcionales) deOpcional[nivel] = 'no-alcanza';
    } else if (diez === 'cumple' && (conOpcionales || conNota.length)) {
      necesarias[nivel] = menor(nivel, conOpcionales);
      if (conOpcionales) deOpcional[nivel] = necesarias[nivel];
    }
  }
  for (const { e } of conNota) r.set(e.id, necesarias);
  if (Object.values(deOpcional).some(n => n !== 'no-alcanza')) {
    const cuentan = conteoDe(completa(10, true));
    for (const e of vacias) if (cuentan.get(e.id)?.cuenta) r.set(e.id, deOpcional);
  }
  return r;
}

function frase(n: Necesaria): string {
  if (n === 'aprobada') return 'tiene que quedar aprobada';
  if (n === 'alcanza') return 'con lo cargado ya alcanza';
  return n === 'no-alcanza' ? 'ya no alcanza' : `${formatearNota(n)} o más`;
}

/** «Para promocionar, 8 o más · para regularizar, 5 o más». */
export function textoNecesarias(n: Necesarias | undefined): string | null {
  if (n?.promocion === 'aprobada' && n.regular === 'aprobada') return 'Tiene que quedar aprobada';
  const partes = [
    ...(n?.promocion === undefined ? [] : [`para promocionar, ${frase(n.promocion)}`]),
    ...(n?.regular === undefined ? [] : [`para regularizar, ${frase(n.regular)}`]),
  ];
  const texto = partes.join(' · ');
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : null;
}
