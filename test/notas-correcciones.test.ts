// Correcciones sobre las opciones nuevas: nada se guarda que no se pueda leer, una opcional vacía puede salvar, y sin
// ninguna obligatoria cargada no hay «cumple».

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CriterioAprobacion, Cursada, DatosUsuario, Evaluacion, ReglaCursada, SistemaNotas } from '../src/motor/tipos.ts';
import * as A from '../src/datos/acciones.ts';
import { crearBackup, leerBackup, serializarBackup, leerBackupTexto } from '../src/datos/backup.ts';
import * as R from '../src/vista/resumen-cursada.ts';
import * as S from '../src/vista/estructura.ts';
import * as E from '../src/vista/editor-notas.ts';
import { PARTE_PUNTOS } from '../src/vista/seguimiento.ts';
import { estadoEnCurso } from '../src/vista/inicio.ts';
import { aplicarImportacion, decisionInicial } from '../src/vista/importar/propuesta.ts';
import { plan, usuario } from './ayuda.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const reglas: ReglaCursada[] = JSON.parse(readFileSync(join(raiz, 'datos/reglas/utn-frvm-isi-2026.json'), 'utf8')).reglas;
const regla = (id: string) => reglas.find(r => r.materiaId === id)!;

let n = 0;
const nuevoId = () => `n${++n}`;
const ev = (id: string, nota: number | null, extra: Partial<Evaluacion> = {}): Evaluacion => ({ id, nombre: id, tipo: 'parcial', nota, ...extra });
const opcional = (id: string, nota: number | null, extra: Partial<Evaluacion> = {}) => ev(id, nota, { opcional: true, ...extra });
const cursada = (extra: Partial<Cursada> = {}): Cursada => ({ id: '2026-1C', ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando', ...extra });
const datos = (c: Cursada, extra: Partial<DatosUsuario> = {}) => usuario([{ materiaId: 'fisica-1', cursadas: [c], finales: [] }], extra);
const prom: CriterioAprobacion = { promocion: { promedioMin: 8 }, regular: { promedioMin: 6 } };
const soloCada: CriterioAprobacion = { promocion: { cadaInstanciaMin: 8 }, regular: { cadaInstanciaMin: 6 } };
const estado = (c: Parameters<typeof R.resumenCursada>[0], nivel: 'promocion' | 'regular', r?: ReglaCursada) => R.resumenCursada(c, r).veredicto?.[nivel]?.estado;
const unaParte = (mejores?: number) => ({ partes: [{ id: 'p', nombre: 'P', peso: 1, ...(mejores ? { mejores } : {}) }], sinMinimo: true });
const enP = (e: Evaluacion) => ({ ...e, parte: 'p' });

/** Lo guardado se puede volver a leer, en el dispositivo y como archivo. */
function seLee(d: DatosUsuario, donde: string) {
  for (const r of [leerBackup(crearBackup(d)), leerBackupTexto(serializarBackup(crearBackup(d)))]) {
    assert.ok(r.ok, `${donde}: ${r.ok ? '' : r.errores.join('; ')}`);
  }
}

// ---------- Nada ilegible (E2) ----------

const MINIMOS_MALOS = [0, 11, -1, Number.NaN, Number.POSITIVE_INFINITY, '6', null];

test('guardarEvaluacion rechaza un mínimo inválido y devuelve los mismos datos', () => {
  const d = datos(cursada({ evaluaciones: [ev('a', 7)] }));
  for (const minimo of MINIMOS_MALOS) {
    const r = A.guardarEvaluacion(d, 'fisica-1', '2026-1C', ev('a', 7, { minimo: minimo as number }));
    assert.equal(r, d, String(minimo));
  }
  assert.equal(A.guardarEvaluacion(d, 'fisica-1', '2026-1C', ev('a', 7, { minimo: 6, frena: 'regular' as 'promocion' })), d);
  assert.equal(A.guardarEvaluacion(d, 'fisica-1', '2026-1C', ev('a', null, { conceptual: true, resultado: 'bien' as 'aprobado' })), d);
  assert.equal(A.guardarEvaluacion(d, 'fisica-1', '2026-1C', ev('a', 7, { opcional: false as unknown as true })), d);
});

test('editor: un mínimo mal escrito se rechaza con un mensaje en cualquier evaluación', () => {
  const c = cursada({ estructura: unaParte(), evaluaciones: [enP(ev('a', 7)), enP(ev('r', null, { tipo: 'recuperatorio', reemplazaA: 'a' })), ev('s', 5)] });
  for (const texto of ['15', '0', 'abc']) {
    for (const id of ['a', 'r', 's']) {
      const r = E.armar(E.ponerMinimo(E.borradorDe(c), id, texto), c, undefined, nuevoId);
      assert.ok(!r.ok, `${id} ${texto}`);
      assert.equal(r.error, `La nota mínima de «${id}» va de 1 a 10`);
    }
  }
});

test('nada de lo que aceptan las acciones deja los datos sin poder leer', () => {
  let s = 3;
  const azar = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const uno = <T>(l: T[]) => l[Math.floor(azar() * l.length)]!;
  const campo = <T>(k: string, buenos: T[], malos: unknown[]) => (azar() < 0.7 ? {} : { [k]: uno<unknown>(azar() < 0.6 ? buenos : malos) });
  const opciones = () => ({
    ...campo('conceptual', [true], [false, 'si', 1]),
    ...campo('resultado', ['aprobado', 'desaprobado'], ['bien', '', 0]),
    ...campo('minimo', [1, 6, 7.5, 10], MINIMOS_MALOS),
    ...campo('frena', ['promocion'], ['regular', '', true]),
    ...campo('opcional', [true], [false, 'no']),
  });
  const evaluacion = (id: string): Evaluacion => ({
    ...ev(id, azar() < 0.5 ? null : uno([1, 4, 7, 10])),
    ...(azar() < 0.05 ? { nota: uno([0, 11, Number.NaN]) } : {}),
    ...(azar() < 0.05 ? { nombre: '' } : {}),
    ...campo('parte', ['p', 'puntos'], ['x']),
    ...campo('peso', [20, 50], []),
    ...opciones(),
  }) as Evaluacion;
  const estructura = (): Cursada['estructura'] | null => (azar() < 0.4 ? null : { partes: [{ id: uno(['p', 'p', PARTE_PUNTOS]), nombre: 'P', peso: 1, ...campo('mejores', [1, 3, 60], [0, 61, 1.5, Number.NaN, '2', null]) }] } as unknown as Cursada['estructura']);
  const sistema = (): SistemaNotas => ({
    id: 's', nombre: 'S', criterio: prom,
    evaluaciones: [{ nombre: 'A', tipo: 'otra', parte: 0, ...opciones() }, { nombre: 'B', tipo: 'otra', parte: 0 }] as SistemaNotas['evaluaciones'],
    partes: estructura()?.partes.map(p => ({ nombre: p.nombre, peso: p.peso, ...(p.mejores !== undefined ? { mejores: p.mejores } : {}) })) ?? [{ nombre: 'P', peso: 1 }],
  });
  let d = datos(cursada({ evaluaciones: [ev('a', 7), ev('b', null)] }));
  const aceptadas: Record<string, number> = {};
  const rechazadas: Record<string, number> = {};
  const m = { clave: 'c', nombre: 'F', sugerida: { id: 'fisica-1' }, ciclo: 2026, finales: [], estado: [], totales: [], notas: [], ignorados: [], noImportables: [] };
  for (let i = 0; i < 4000; i++) {
    const c = d.materias[0]!.cursadas[0]!;
    const id = uno(['a', 'b', 'c', ...(c.evaluaciones ?? []).map(e => e.id)]);
    const caso = uno(['evaluacion', 'resultado', 'notas', 'sistema', 'usar', 'partida', 'importar']);
    let r = d;
    if (caso === 'evaluacion') r = A.guardarEvaluacion(d, 'fisica-1', c.id, evaluacion(id));
    if (caso === 'resultado') r = A.cargarResultado(d, 'fisica-1', c.id, id, uno(['aprobado', 'desaprobado', null, 'bien' as 'aprobado']));
    if (caso === 'notas') r = A.guardarNotas(d, 'fisica-1', c.id, { estructura: estructura() ?? null, evaluaciones: [evaluacion('a'), evaluacion('b')], criterio: prom });
    if (caso === 'sistema') r = A.guardarSistemaNotas(d, sistema());
    if (caso === 'usar') r = A.usarSistemaNotas(d, 'fisica-1', c.id, sistema(), nuevoId);
    if (caso === 'partida') {
      const b = E.aplicarPartida(E.borradorDe(c), c, { tipo: 'sistema', sistema: sistema(), clave: 'k', nombre: 'S', detalle: '' }, nuevoId);
      const armado = E.armar(E.ponerMinimo(b, b.items[0]?.e.id ?? '', uno(['', '6', '15', 'abc'])), c, undefined, nuevoId);
      if (armado.ok) r = A.guardarNotas(d, 'fisica-1', c.id, armado.guardado);
    }
    if (caso === 'importar') {
      const item = { clave: 'e0', nombre: uno(['a', 'nueva', '']), tipo: 'tp' as const, nota: uno([8, 11, Number.NaN]) };
      const im = { ...m, evaluaciones: [item] } as never;
      r = aplicarImportacion(d, [{ m: im, d: { ...decisionInicial(im, plan), elecciones: { e0: 'importado' } } }], nuevoId);
    }
    seLee(r, `${caso} #${i}`);
    const cuenta = r === d || JSON.stringify(r) === JSON.stringify(d) ? rechazadas : aceptadas;
    cuenta[caso] = (cuenta[caso] ?? 0) + 1;
    d = (r.materias[0]!.cursadas[0]!.evaluaciones?.length ?? 0) > 8 ? datos(cursada({ evaluaciones: [ev('a', 7), ev('b', null)] })) : r;
  }
  for (const caso of ['evaluacion', 'notas', 'sistema', 'usar', 'partida', 'importar']) assert.ok(aceptadas[caso]! > 20 && rechazadas[caso]! > 0, `${caso}: ${aceptadas[caso]} / ${rechazadas[caso]}`);
});

// ---------- Inicio ----------

test('Inicio: con solo una opcional cargada no dice ningún nivel', () => {
  for (const nota of [2, 7, 10]) {
    const c = cursada({ criterio: prom, evaluaciones: [ev('a', null), opcional('o', nota)] });
    assert.equal(estadoEnCurso({ cursada: c, porCerrar: null }).etiqueta, 'Solo opcionales', String(nota));
  }
  // con una obligatoria, la opcional sigue contando como antes
  assert.equal(estadoEnCurso({ cursada: cursada({ evaluaciones: [ev('a', 8), opcional('o', 2)] }), porCerrar: null }).etiqueta, 'Nota de promoción');
});

// ---------- Una opcional vacía todavía puede salvar (E6, E8) ----------

test('lista: «no alcanza» pasa a pendiente si una opcional vacía lo salva, y se dice qué nota', () => {
  const c = { criterio: { ...prom, instancias: 2 }, evaluaciones: [ev('a', 5), ev('b', 5), opcional('o', null)] };
  assert.equal(estado(c, 'regular'), 'pendiente');
  assert.equal(estado(c, 'promocion'), 'no-cumple');
  assert.deepEqual(R.notasNecesarias(c).get('o'), { regular: 8, promocion: 'no-alcanza' });
  assert.equal(estado({ ...c, evaluaciones: [ev('a', 5), ev('b', 5), opcional('o', 8)] }, 'regular'), 'cumple');
  assert.equal(estado({ ...c, evaluaciones: [ev('a', 5), ev('b', 5), opcional('o', 7)] }, 'regular'), 'no-cumple');
  // vacía, nunca frena un «cumple»
  assert.equal(estado({ ...c, evaluaciones: [ev('a', 6), ev('b', 6), opcional('o', null)] }, 'regular'), 'cumple');
});

test('partes: la opcional vacía salva el promedio y el mínimo de la parte', () => {
  const c = { estructura: { partes: [{ id: 'p', nombre: 'P', peso: 1 }] }, criterio: prom, evaluaciones: [enP(ev('a', 5)), enP(ev('b', 5)), enP(opcional('o', null))] };
  assert.equal(estado(c, 'regular'), 'pendiente');
  assert.equal(R.resumenCursada(c).calculo!.partes[0]!.estado, 'pendiente');
  assert.deepEqual(R.notasNecesarias(c).get('o'), { regular: 8, promocion: 'no-alcanza' });
});

test('con una obligatoria pendiente que sola no llega, la nota es para ella y para la opcional', () => {
  const c = { criterio: { ...prom, instancias: 2 }, evaluaciones: [ev('a', 1), ev('b', null), opcional('o', null)] };
  assert.equal(estado(c, 'regular'), 'pendiente');
  const nec = R.notasNecesarias(c);
  assert.equal(nec.get('b')!.regular, 8.5);
  assert.equal(nec.get('o')!.regular, 8.5);
});

test('regla de notas de la cátedra: la opcional vacía también puede salvar', () => {
  const c = { evaluaciones: [ev('a', 6), ev('b', 6), opcional('o', null)] };
  const r = regla('fisica-1');
  assert.equal(estado(c, 'promocion', r), 'pendiente');
  assert.equal(R.notasNecesarias(c, r).get('o')!.promocion, 9);
  assert.equal(estado(c, 'regular', r), 'cumple');
});

// ---------- Opcionales con una regla por puntos ----------

const puntos = (...extra: Evaluacion[]) => ({
  estructura: S.estructuraDeCatedra(regla('algoritmos-estructuras-datos'))!.estructura,
  evaluaciones: [ev('a', 6, { parte: PARTE_PUNTOS, peso: 50 }), ev('b', 8, { parte: PARTE_PUNTOS, peso: 50 }), ...extra],
});
const extra = (nota: number | null, peso: number) => opcional('o', nota, { parte: PARTE_PUNTOS, peso });
const AED = () => regla('algoritmos-estructuras-datos');

test('puntos: una opcional que sube cuenta, y puede alcanzar el umbral', () => {
  assert.equal(estado(puntos(), 'promocion', AED()), 'no-cumple');
  const c = puntos(extra(10, 60));
  assert.equal(estado(c, 'promocion', AED()), 'cumple');
  assert.equal(R.resumenCursada(c, AED()).total, 8.125);
  assert.match(R.resumenCursada(c, AED()).veredicto!.promocion!.detalles[0]!, /81,25 de 100/);
});

test('puntos: una opcional que baja se ignora', () => {
  const c = puntos(extra(2, 60));
  const r = R.resumenCursada(c, AED());
  assert.equal(r.total, 7);
  assert.deepEqual(r.conteo.get('o'), { cuenta: false, motivo: 'opcional' });
  assert.match(r.veredicto!.promocion!.detalles[0]!, /70 de 100/);
});

test('puntos: si solo la opcional mantiene alcanzable el umbral, queda pendiente con su nota', () => {
  const c = puntos(extra(null, 60));
  assert.equal(estado(c, 'promocion', AED()), 'pendiente');
  assert.equal(R.notasNecesarias(c, AED()).get('o')!.promocion, 9.67);
  assert.equal(estado(puntos(extra(9.67, 60)), 'promocion', AED()), 'cumple');
  assert.equal(estado(puntos(extra(9.66, 60)), 'promocion', AED()), 'no-cumple');
  // con pocos puntos no llega ni con 10
  assert.equal(estado(puntos(extra(null, 20)), 'promocion', AED()), 'no-cumple');
});

// ---------- Sin ninguna obligatoria cargada ----------

test('sin ninguna obligatoria cargada no hay «cumple»', () => {
  const partes = { estructura: unaParte(), criterio: soloCada, evaluaciones: [enP(opcional('o', 10))] };
  assert.equal(estado(partes, 'regular'), 'pendiente');
  assert.equal(estado(partes, 'promocion'), 'pendiente');
  assert.equal(estado({ ...partes, evaluaciones: [enP(opcional('o', null))] }, 'regular'), 'pendiente');
  assert.equal(estado({ criterio: soloCada, evaluaciones: [opcional('o', 10)] }, 'regular'), 'pendiente');
  assert.equal(estado({ ...partes, evaluaciones: [enP(opcional('o', 10)), ev('s', 9)] }, 'regular'), 'pendiente');
  // una de aprobado o desaprobado cargada sí es un resultado
  assert.equal(estado({ ...partes, evaluaciones: [enP(ev('t', null, { conceptual: true, resultado: 'aprobado' }))] }, 'regular'), 'cumple');
});

// ---------- El tiempo de «qué nota necesito» no cambia resultados ----------

test('«mejores» con mínimo propio: la nota es la misma que probando una por una', t => {
  let s = 17;
  const azar = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const ent = (a: number, b: number) => a + Math.floor(azar() * (b - a + 1));
  let comparadas = 0;
  let conHueco = 0;
  for (let k = 0; k < 120; k++) {
    const cada = ent(6, 8);
    const evaluaciones = Array.from({ length: ent(2, 5) }, (_, i) => enP(ev(`e${i}`, azar() < 0.5 ? ent(8, 2 * cada) / 2 : null, azar() < 0.5 ? { minimo: ent(2, cada - 1) } : {})));
    if (azar() < 0.3) evaluaciones.push(enP(opcional('o', azar() < 0.5 ? ent(2, 10) : null)));
    const c = cursada({
      estructura: unaParte(ent(1, 3)),
      criterio: { promocion: { cadaInstanciaMin: cada, ...(azar() < 0.5 ? { promedioMin: ent(cada, 9) } : {}) }, regular: { cadaInstanciaMin: cada - 2 } },
      evaluaciones,
    });
    const necesarias = R.notasNecesarias(c);
    const pendiente = evaluaciones.find(e => !e.opcional && e.nota === null);
    if (!pendiente) continue;
    for (const nivel of ['promocion', 'regular'] as const) {
      const v: R.Necesaria | undefined = necesarias.get(pendiente.id)?.[nivel];
      if (v === undefined) continue;
      const conOpcional = necesarias.get('o')?.[nivel] !== undefined;
      const con = (x: number) => estado({ ...c, evaluaciones: evaluaciones.map(e => (e.nota === null && (!e.opcional || conOpcional) ? { ...e, nota: x } : e)) }, nivel);
      let menor = 1001;
      while (menor > 100 && con((menor - 1) / 100) === 'cumple') menor--;
      const esperado = menor === 1001 ? 'no-alcanza' : menor === 100 ? 'alcanza' : menor / 100;
      assert.equal(v, esperado, `#${k} ${nivel} ${JSON.stringify(c)}`);
      comparadas++;
      for (let x = 100; x < menor - 1; x += 25) if (con(x / 100) === 'cumple') { conHueco++; break; }
    }
  }
  t.diagnostic(`${comparadas} notas comparadas, ${conHueco} con una nota menor que también cumple`);
  assert.ok(comparadas > 80 && conHueco > 0, `${comparadas} ${conHueco}`);
});
