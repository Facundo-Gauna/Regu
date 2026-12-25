// Aprobado/desaprobado, nota mínima propia, opcionales y «cuentan las mejores N»: formato 3, cálculos, editor y sistemas.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CriterioAprobacion, Cursada, DatosUsuario, Evaluacion, ReglaCursada, SistemaNotas } from '../src/motor/tipos.ts';
import * as A from '../src/datos/acciones.ts';
import { crearBackup, leerBackup, VERSION_ESQUEMA } from '../src/datos/backup.ts';
import { AlmacenMemoria, desempaquetar, empaquetar } from '../src/datos/almacen.ts';
import { guardarCopia, descargarCopia } from '../src/datos/drive.ts';
import * as R from '../src/vista/resumen-cursada.ts';
import * as S from '../src/vista/estructura.ts';
import * as E from '../src/vista/editor-notas.ts';
import { seguimientoCursada, resumenCorto, PARTE_PUNTOS } from '../src/vista/seguimiento.ts';
import { aplicarSistema, formaDeCursada, sistemaDeCursada } from '../src/vista/sistemas.ts';
import { aplicarPlantilla } from '../src/vista/plantillas.ts';
import { estadoEnCurso } from '../src/vista/inicio.ts';
import { aplicarImportacion, decisionInicial } from '../src/vista/importar/propuesta.ts';
import { plan, usuario } from './ayuda.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const reglas: ReglaCursada[] = JSON.parse(readFileSync(join(raiz, 'datos/reglas/utn-frvm-isi-2026.json'), 'utf8')).reglas;
const regla = (id: string) => reglas.find(r => r.materiaId === id)!;

let n = 0;
const nuevoId = () => `n${++n}`;
const ev = (id: string, nota: number | null, extra: Partial<Evaluacion> = {}): Evaluacion => ({ id, nombre: id, tipo: 'parcial', nota, ...extra });
const conceptual = (id: string, resultado?: 'aprobado' | 'desaprobado', extra: Partial<Evaluacion> = {}) => ev(id, null, { conceptual: true, ...(resultado ? { resultado } : {}), ...extra });
const cursada = (extra: Partial<Cursada> = {}): Cursada => ({ id: '2026-1C', ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando', ...extra });
const datos = (c: Cursada, extra: Partial<DatosUsuario> = {}) => usuario([{ materiaId: 'fisica-1', cursadas: [c], finales: [] }], extra);
const guardada = (d: DatosUsuario) => d.materias[0]!.cursadas[0]!;
const cada86: CriterioAprobacion = { promocion: { cadaInstanciaMin: 8 }, regular: { cadaInstanciaMin: 6 }, instancias: 2 };
const prom: CriterioAprobacion = { promocion: { promedioMin: 8 }, regular: { promedioMin: 6 } };
const estados = (c: Parameters<typeof R.resumenCursada>[0], r?: ReglaCursada) => {
  const v = R.resumenCursada(c, r).veredicto;
  return [v?.promocion?.estado, v?.regular?.estado];
};
const unaParte = (mejores?: number) => ({ partes: [{ id: 'p', nombre: 'P', peso: 1, ...(mejores ? { mejores } : {}) }], sinMinimo: true });
const enP = (id: string, nota: number | null, extra: Partial<Evaluacion> = {}) => ev(id, nota, { parte: 'p', ...extra });

// ---------- Formato 3 (S12, E2, E3) ----------

const NUEVAS: Cursada[] = [
  cursada({ evaluaciones: [conceptual('tp')] }),
  cursada({ evaluaciones: [conceptual('tp', 'aprobado', { frena: 'promocion' })] }),
  cursada({ evaluaciones: [ev('a', 7, { minimo: 6 })] }),
  cursada({ evaluaciones: [ev('a', 7, { opcional: true })] }),
  cursada({ estructura: unaParte(1), evaluaciones: [enP('a', 7), enP('b', null)] }),
];

test('formato: 3 solo si se usa alguna opción nueva; si no, 1 o 2 como siempre', () => {
  assert.equal(VERSION_ESQUEMA, 3);
  assert.equal(crearBackup(datos(cursada({ evaluaciones: [ev('a', 7)] }))).schemaVersion, 1);
  assert.equal(crearBackup(datos(cursada({ estructura: unaParte(), evaluaciones: [enP('a', 7)] }))).schemaVersion, 2);
  for (const c of NUEVAS) assert.equal(crearBackup(datos(c)).schemaVersion, 3, JSON.stringify(c));
  const sistema: SistemaNotas = { id: 's', nombre: 'S', criterio: prom, evaluaciones: [{ nombre: 'TP', tipo: 'tp', conceptual: true }] };
  assert.equal(crearBackup(datos(cursada(), { sistemasNotas: [sistema] })).schemaVersion, 3);
});

test('formato 3: dispositivo, archivo y Drive conservan cada campo nuevo', async () => {
  const sistema: SistemaNotas = {
    id: 's', nombre: 'S', criterio: prom, partes: [{ nombre: 'P', peso: 1, mejores: 2 }],
    evaluaciones: [{ nombre: 'TP', tipo: 'tp', parte: 0, conceptual: true, frena: 'promocion' }, { nombre: 'I', tipo: 'otra', parte: 0, minimo: 6, frena: 'promocion' }, { nombre: 'X', tipo: 'otra', parte: 0, opcional: true }],
  };
  const c = cursada({ estructura: unaParte(2), evaluaciones: [conceptual('t', 'desaprobado', { parte: 'p', frena: 'promocion' }), enP('i', 7, { minimo: 6 }), enP('x', null, { opcional: true })] });
  const d = datos(c, { sistemasNotas: [sistema] });
  assert.deepEqual(desempaquetar(JSON.parse(JSON.stringify(empaquetar(d)))), d);
  const memoria = new AlmacenMemoria();
  await memoria.guardarUsuario(d);
  assert.deepEqual(await memoria.cargarUsuario(), d);
  let cuerpo = '';
  const f = (async (_u: unknown, init?: RequestInit) => {
    if (init?.method) cuerpo = String(init.body);
    return init?.method
      ? new Response(JSON.stringify({ id: 'N', name: 'n', modifiedTime: '2026-12-07T10:00:00.000Z' }))
      : new Response(cuerpo.split('\r\n').find(l => l.startsWith('{"app"'))!);
  }) as typeof fetch;
  await guardarCopia(f, 'T', { clave: 'k', nombre: 'n', contenido: JSON.stringify(crearBackup(d)) });
  assert.deepEqual(desempaquetar(JSON.parse(await descargarCopia(f, 'T', 'N'))), d);
});

test('formato 3: cada combinación inválida se rechaza con un mensaje claro', () => {
  const rechaza = (c: object, mensaje: RegExp, extra: object = {}) => {
    const sobre = { app: 'regu', schemaVersion: 3, datos: { ...datos(cursada()), materias: [{ materiaId: 'fisica-1', cursadas: [{ ...cursada(), ...c }], finales: [] }], ...extra } };
    const r = leerBackup(sobre, plan);
    assert.ok(!r.ok, `debería rechazar ${JSON.stringify(c)}`);
    assert.match(r.errores.join('; '), mensaje);
  };
  const una = (e: object) => ({ evaluaciones: [{ ...ev('a', null), ...e }] });
  rechaza(una({ conceptual: false }), /conceptual: debe ser true/);
  rechaza(una({ conceptual: true, nota: 7 }), /no lleva nota/);
  rechaza(una({ conceptual: true, peso: 50 }), /no lleva porcentaje/);
  rechaza(una({ conceptual: true, minimo: 6 }), /no lleva nota mínima/);
  rechaza(una({ resultado: 'aprobado' }), /resultado es solo/);
  rechaza(una({ conceptual: true, resultado: 'bien' }), /resultado: debe ser uno de/);
  rechaza(una({ opcional: true, minimo: 6 }), /opcional no lleva nota mínima/);
  rechaza(una({ opcional: 'si' }), /opcional: debe ser true/);
  rechaza(una({ minimo: 11 }), /minimo: debe ser un número entre 1 y 10/);
  rechaza(una({ minimo: 6, frena: 'regular' }), /frena: debe ser uno de promocion/);
  rechaza(una({ frena: 'promocion' }), /frena es solo/);
  const parte = (mejores: unknown, extra: object = {}, id = 'p') => ({ estructura: { partes: [{ id, nombre: 'P', peso: 1, mejores }] }, evaluaciones: [{ ...ev('a', 7), parte: id, ...extra }] });
  for (const m of [0, 1.5, 61, '2']) rechaza(parte(m), /mejores: debe ser un entero entre 1 y 60/);
  rechaza(parte(1, { peso: 100 }), /no va con porcentajes/);
  rechaza(parte(1, {}, PARTE_PUNTOS), /puntos/);
  const sistema = (e: object, p: object = {}) => ({ sistemasNotas: [{ id: 's', nombre: 'S', criterio: prom, partes: [{ nombre: 'P', peso: 1, ...p }], evaluaciones: [{ nombre: 'A', tipo: 'otra', parte: 0, ...e }] }] });
  rechaza({}, /no lleva porcentaje/, sistema({ conceptual: true, peso: 10 }));
  rechaza({}, /resultado/, sistema({ conceptual: true, resultado: 'aprobado' }));
  rechaza({}, /no va con porcentajes/, sistema({ peso: 100 }, { mejores: 1 }));
});

test('formato 1 y 2: se leen igual que siempre, aunque traigan claves con esos nombres', () => {
  for (const version of [1, 2]) {
    const sobre = { app: 'regu', schemaVersion: version, datos: datos(cursada({ evaluaciones: [{ ...ev('a', 7), opcional: false, minimo: 99, conceptual: 'x' } as unknown as Evaluacion] })) };
    const r = leerBackup(sobre, plan);
    assert.ok(r.ok);
    assert.deepEqual(guardada(r.datos).evaluaciones, [ev('a', 7)]);
  }
});

// ---------- Escrituras ----------

test('las acciones nunca dejan guardado algo que después no se pueda leer', () => {
  const d = datos(cursada({ estructura: unaParte(1), evaluaciones: [enP('a', 7), conceptual('t', undefined, { parte: 'p' })] }));
  assert.equal(A.guardarEvaluacion(d, 'fisica-1', '2026-1C', { ...conceptual('t', undefined, { parte: 'p' }), nota: 8 }), d);
  assert.equal(A.guardarEvaluacion(d, 'fisica-1', '2026-1C', enP('a', 7, { peso: 50 })), d);
  const invalida = [enP('a', 7, { opcional: true, minimo: 6 })];
  assert.equal(A.guardarEstructura(d, 'fisica-1', '2026-1C', unaParte(), invalida), d);
  assert.equal(A.guardarNotas(d, 'fisica-1', '2026-1C', { estructura: unaParte(), evaluaciones: invalida, criterio: prom }), d);
});

test('editar o importar una evaluación no le saca sus opciones', () => {
  const d = datos(cursada({ evaluaciones: [ev('a', 7, { minimo: 6, frena: 'promocion' }), ev('o', 5, { opcional: true })] }));
  const despues = A.guardarEvaluacion(d, 'fisica-1', '2026-1C', ev('a', 9));
  assert.deepEqual(guardada(despues).evaluaciones![0], ev('a', 9, { minimo: 6, frena: 'promocion' }));
  assert.deepEqual(guardada(A.guardarEvaluacion(d, 'fisica-1', '2026-1C', ev('o', 6))).evaluaciones![1], ev('o', 6, { opcional: true }));
});

test('importar una nota nunca le pone número a una de aprobado o desaprobado', () => {
  const d = datos(cursada({ evaluaciones: [conceptual('TP 1', 'aprobado')] }));
  const m = { clave: 'c', nombre: 'F', sugerida: { id: 'fisica-1' }, ciclo: 2026, evaluaciones: [{ clave: 'e0', nombre: 'TP 1', tipo: 'tp', nota: 8 }], finales: [], estado: [], totales: [], notas: [], ignorados: [], noImportables: [] } as never;
  const r = aplicarImportacion(d, [{ m, d: { ...decisionInicial(m, plan), elecciones: { e0: 'importado' } } }], nuevoId);
  assert.deepEqual(guardada(r).evaluaciones, guardada(d).evaluaciones);
});

test('cargar el resultado de una conceptual, y sacarlo; en una con nota no hace nada', () => {
  const d = datos(cursada({ evaluaciones: [conceptual('t'), ev('a', 7)] }));
  const con = A.cargarResultado(d, 'fisica-1', '2026-1C', 't', 'aprobado');
  assert.deepEqual(guardada(con).evaluaciones![0], conceptual('t', 'aprobado'));
  assert.deepEqual(guardada(A.cargarResultado(con, 'fisica-1', '2026-1C', 't', null)).evaluaciones![0], conceptual('t'));
  assert.equal(A.cargarResultado(d, 'fisica-1', '2026-1C', 'a', 'aprobado'), d);
});

// ---------- Conceptual (S8, E4) ----------

test('conceptual: no entra en promedios, «cada nota» ni instancias', () => {
  const c = { criterio: cada86, evaluaciones: [ev('a', 9), ev('b', 9), conceptual('t', 'aprobado')] };
  assert.equal(R.resumenCursada(c).total, 9);
  assert.equal(seguimientoCursada(c).conNota, 2);
  assert.deepEqual(seguimientoCursada(c).pendientes, []);
  assert.deepEqual(estados(c), ['cumple', 'cumple']);
  assert.deepEqual(estados({ criterio: cada86, evaluaciones: [ev('a', 9), conceptual('t', 'aprobado')] }), ['pendiente', 'pendiente']);
});

test('conceptual desaprobada: no alcanza en lo que frena; sin cargar, no puede cumplir', () => {
  const de = (t: Evaluacion) => estados({ criterio: cada86, evaluaciones: [ev('a', 9), ev('b', 9), t] });
  assert.deepEqual(de(conceptual('t', 'desaprobado')), ['no-cumple', 'no-cumple']);
  assert.deepEqual(de(conceptual('t', 'desaprobado', { frena: 'promocion' })), ['no-cumple', 'cumple']);
  assert.deepEqual(de(conceptual('t')), ['pendiente', 'pendiente']);
  assert.deepEqual(de(conceptual('t', undefined, { frena: 'promocion' })), ['pendiente', 'cumple']);
  assert.deepEqual(de(conceptual('t', 'desaprobado', { opcional: true })), ['cumple', 'cumple']);
});

test('conceptual con partes, con la regla de la cátedra y con su recuperatorio', () => {
  const partes = { estructura: unaParte(), criterio: prom, evaluaciones: [enP('a', 9), conceptual('t', 'desaprobado', { parte: 'p' })] };
  assert.deepEqual(estados(partes), ['no-cumple', 'no-cumple']);
  const fisica = regla('fisica-1');
  const notas = [ev('a', 10), ev('b', 10), ev('c', 10), ev('d', 10)];
  assert.equal(estados({ evaluaciones: notas }, fisica)[1], 'cumple');
  assert.deepEqual(estados({ evaluaciones: [...notas, conceptual('t', 'desaprobado')] }, fisica), ['no-cumple', 'no-cumple']);
  assert.equal(estados({ evaluaciones: [...notas, conceptual('t')] }, fisica)[1], 'pendiente');
  const recu = conceptual('r', 'aprobado', { tipo: 'recuperatorio', reemplazaA: 't' });
  assert.deepEqual(estados({ criterio: cada86, evaluaciones: [ev('a', 9), ev('b', 9), conceptual('t', 'desaprobado'), recu] }), ['cumple', 'cumple']);
  // un recuperatorio con número no aprueba una conceptual
  const conNumero = ev('r', 10, { tipo: 'recuperatorio', reemplazaA: 't' });
  assert.deepEqual(estados({ criterio: cada86, evaluaciones: [ev('a', 9), ev('b', 9), conceptual('t', 'desaprobado'), conNumero] }), ['no-cumple', 'no-cumple']);
});

// ---------- Nota mínima propia (S9, S15, E5) ----------

test('mínimo propio: reemplaza a «cada nota» en lo que frena; en lo demás sigue el general', () => {
  const de = (i: Evaluacion) => estados({ criterio: cada86, evaluaciones: [ev('a', 9), i] });
  assert.deepEqual(de(ev('i', 5, { minimo: 5 })), ['cumple', 'cumple']);
  assert.deepEqual(de(ev('i', 5, { minimo: 5, frena: 'promocion' })), ['cumple', 'no-cumple']);
  assert.deepEqual(de(ev('i', 7, { minimo: 9 })), ['no-cumple', 'no-cumple']);
  assert.deepEqual(de(ev('i', 8, { minimo: 9, frena: 'promocion' })), ['no-cumple', 'cumple']);
  assert.deepEqual(de(ev('i', null, { minimo: 6 })), ['pendiente', 'pendiente']);
});

test('mínimo propio: con la regla de la cátedra solo suma exigencia', () => {
  const fisica = regla('fisica-1');
  const base = [ev('a', 10), ev('b', 10), ev('c', 10)];
  const sola = estados({ evaluaciones: [...base, ev('d', 4)] }, fisica);
  assert.deepEqual(estados({ evaluaciones: [...base, ev('d', 4, { minimo: 1 })] }, fisica), sola);
  assert.deepEqual(estados({ evaluaciones: [...base, ev('d', 8, { minimo: 9 })] }, fisica), ['no-cumple', 'no-cumple']);
});

// ---------- Opcional (S11, S14, E6) ----------

test('opcional: cuenta solo si sube el promedio, vacía no frena y nunca frena por baja', () => {
  const de = (o: number | null) => ({ criterio: { ...prom, instancias: 2 }, evaluaciones: [ev('a', 8), ev('b', 8), ev('o', o, { opcional: true })] });
  assert.equal(R.resumenCursada(de(10)).total, 8.67);
  assert.equal(R.resumenCursada(de(2)).total, 8);
  assert.equal(R.resumenCursada(de(8)).total, 8);
  for (const o of [10, 2, null]) assert.deepEqual(estados(de(o)), ['cumple', 'cumple'], String(o));
  assert.deepEqual(R.resumenCursada(de(2)).conteo.get('o'), { cuenta: false, motivo: 'opcional' });
  assert.equal(R.textoConteo(R.resumenCursada(de(2)).conteo.get('o')), 'No cuenta: bajaría el promedio');
  assert.deepEqual(R.resumenCursada(de(10)).conteo.get('o'), { cuenta: true });
  assert.deepEqual(seguimientoCursada(de(null)).pendientes, []);
  assert.deepEqual(seguimientoCursada(de(2)).debajo, []);
  // no ocupa el lugar de una nota obligatoria
  assert.deepEqual(estados({ criterio: cada86, evaluaciones: [ev('a', 9), ev('o', 10, { opcional: true })] }), ['pendiente', 'pendiente']);
});

test('opcional con porcentajes: las obligatorias suman 100 y la opcional suma aparte', () => {
  const de = (o: number | null) => ({ estructura: unaParte(), criterio: prom, evaluaciones: [enP('a', 6, { peso: 50 }), enP('b', 6, { peso: 50 }), enP('o', o, { opcional: true, peso: 100 })] });
  assert.equal(R.resumenCursada(de(10)).total, 8);
  assert.equal(R.resumenCursada(de(3)).total, 6);
  assert.equal(R.resumenCursada(de(null)).total, 6);
  assert.deepEqual(estados(de(10)), ['cumple', 'cumple']);
  // vacía todavía puede salvar la promoción
  assert.deepEqual(estados(de(null)), ['pendiente', 'cumple']);
  assert.deepEqual(S.porcentajeDeParte(de(1).evaluaciones, 'p'), { pide: true, otras: 100 });
});

test('opcional puede salvar lo que todavía falta: la cuenta de lo que necesitás y el veredicto coinciden', () => {
  const c = { criterio: { ...prom, instancias: 2 }, evaluaciones: [ev('a', 6), ev('b', null), ev('o', 10, { opcional: true })] };
  assert.deepEqual(R.notasNecesarias(c).get('b'), { promocion: 8, regular: 2 });
  assert.equal(R.notasNecesarias(c).get('o'), undefined);
  assert.equal(estados(c)[0], 'pendiente');
});

// ---------- Mejores N (S10, E7) ----------

test('mejores N: las descartadas no cuentan ni frenan por «cada nota»', () => {
  const c = { estructura: unaParte(2), criterio: cada86, evaluaciones: [enP('a', 9), enP('b', 3), enP('c', 8)] };
  const r = R.resumenCursada(c);
  assert.equal(r.total, 8.5);
  assert.deepEqual(estados(c), ['cumple', 'cumple']);
  assert.deepEqual(r.conteo.get('b'), { cuenta: false, motivo: 'mejores', mejores: 2 });
  assert.equal(R.textoConteo(r.conteo.get('b')), 'No cuenta: están las mejores 2');
  assert.deepEqual(seguimientoCursada(c).debajo, []);
  assert.equal(resumenCorto(c), 'Con lo cargado 8,5');
});

test('mejores N: el mínimo propio de una descartada sí se exige', () => {
  const c = { estructura: unaParte(2), criterio: cada86, evaluaciones: [enP('a', 9), enP('b', 3, { minimo: 6 }), enP('c', 8)] };
  assert.deepEqual(estados(c), ['no-cumple', 'no-cumple']);
});

test('mejores N: con N cargadas ya hay veredicto; «no alcanza» solo si ni con 10 en lo que falta', () => {
  const de = (...notas: (number | null)[]) => ({ estructura: unaParte(2), criterio: cada86, evaluaciones: notas.map((x, i) => enP(`e${i}`, x)) });
  assert.deepEqual(estados(de(9, 9, null)), ['cumple', 'cumple']);
  assert.deepEqual(estados(de(9, 3, null)), ['pendiente', 'pendiente']);
  assert.deepEqual(estados(de(3, 3, null)), ['no-cumple', 'no-cumple']);
  assert.deepEqual(estados(de(9, null, null)), ['pendiente', 'pendiente']);
  assert.deepEqual(R.notasNecesarias(de(9, 3, null)).get('e2'), { promocion: 8, regular: 6 });
});

test('mejores N con varias partes y mínimo de parte', () => {
  const estructura = { partes: [{ id: 'p', nombre: 'P', peso: 1, mejores: 1 }, { id: 'q', nombre: 'Q', peso: 1 }], minimoParte: 6 };
  const c = { estructura, criterio: prom, evaluaciones: [enP('a', 4), enP('b', null), ev('c', 10, { parte: 'q' })] };
  assert.deepEqual(estados(c), ['pendiente', 'pendiente']);
  assert.equal(R.resumenCursada(c).calculo!.partes[0]!.estado, 'pendiente');
  assert.deepEqual(R.notasNecesarias(c).get('b'), { promocion: 6, regular: 6 });
});

test('cátedra: «mejores» no le saca exigencia a la regla', () => {
  const r = regla('algebra-geometria-analitica');
  const de = S.estructuraDeCatedra(r)!;
  const notas = [ev('i1', 10, { parte: 'ra1', peso: 80 }), ev('c1', 1, { parte: 'ra1', peso: 20 }), ev('i2', 8, { parte: 'ra2', peso: 70 }), ev('c2', 8, { parte: 'ra2', peso: 30 }), ev('i3', 8, { parte: 'ra3', peso: 100 })];
  const sola = R.resumenCursada({ estructura: de.estructura, evaluaciones: notas }, r);
  const estructura = { ...de.estructura, partes: de.estructura.partes.map(p => ({ ...p, mejores: 1 })) };
  const con = R.resumenCursada({ estructura, evaluaciones: notas }, r);
  assert.deepEqual(con.veredicto, sola.veredicto);
  assert.equal(con.total, sola.total);
});

// ---------- Qué nota necesito (E8) ----------

test('qué nota necesito: en una conceptual pendiente, tiene que quedar aprobada', () => {
  const c = { criterio: cada86, evaluaciones: [ev('a', 9), ev('b', null), conceptual('t')] };
  const t = R.notasNecesarias(c).get('t');
  assert.deepEqual(t, { promocion: 'aprobada', regular: 'aprobada' });
  assert.equal(R.textoNecesarias(t), 'Tiene que quedar aprobada');
  assert.equal(R.textoNecesarias({ promocion: 'aprobada' }), 'Para promocionar, tiene que quedar aprobada');
  assert.deepEqual(R.notasNecesarias(c).get('b'), { promocion: 8, regular: 6 });
  assert.equal(R.textoNecesarias(R.notasNecesarias({ ...c, evaluaciones: [ev('a', 2), conceptual('t')] }).get('t')), 'Para promocionar, ya no alcanza · para regularizar, ya no alcanza');
});

/** Generador con semilla: las mismas cursadas en cada corrida. */
function azar(semilla: number) {
  let s = semilla;
  const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  return { entero: (a: number, b: number) => a + Math.floor(r() * (b - a + 1)), si: (p: number) => r() < p };
}

function cursadaAlAzar(semilla: number): Cursada {
  const g = azar(semilla);
  const conPartes = g.si(0.6);
  const partes = conPartes ? Array.from({ length: g.entero(1, 3) }, (_, i) => ({ id: `p${i}`, nombre: `P${i}`, peso: g.entero(1, 3), ...(g.si(0.4) ? { mejores: g.entero(1, 2) } : {}) })) : [];
  const items: Evaluacion[] = [];
  for (let i = 0; i < (conPartes ? partes.length * g.entero(1, 3) : g.entero(1, 5)); i++) {
    const parte = conPartes ? { parte: partes[i % partes.length]!.id } : {};
    const nota = g.si(0.55) ? g.entero(2, 20) / 2 : null;
    const frena = g.si(0.3) ? { frena: 'promocion' as const } : {};
    if (g.si(0.15)) items.push(conceptual(`e${i}`, g.si(0.4) ? (g.si(0.8) ? 'aprobado' : 'desaprobado') : undefined, { ...parte, ...frena }));
    else if (g.si(0.2)) items.push(ev(`e${i}`, nota, { ...parte, opcional: true }));
    else items.push(ev(`e${i}`, nota, { ...parte, ...(g.si(0.25) ? { minimo: g.entero(3, 9), ...frena } : {}) }));
  }
  const nivel = (min: number) => ({ ...(g.si(0.6) ? { cadaInstanciaMin: min } : {}), ...(g.si(0.6) ? { promedioMin: min } : {}) });
  const regularMin = g.entero(3, 7);
  const promocion = nivel(g.entero(regularMin, 9));
  const regular = nivel(regularMin);
  const criterio = {
    promocion: Object.keys(promocion).length ? promocion : { promedioMin: 8 },
    regular: Object.keys(regular).length ? regular : { promedioMin: regularMin },
    ...(conPartes ? {} : { instancias: Math.max(1, items.filter(e => !e.conceptual && !e.opcional).length + g.entero(0, 1)) }),
  };
  return cursada({ evaluaciones: items, criterio, ...(conPartes ? { estructura: { partes, ...(g.si(0.5) ? { sinMinimo: true } : { minimoParte: g.entero(3, 7) }) } } : {}) });
}

const usaNuevo = (c: Cursada) => c.evaluaciones!.some(e => e.conceptual || e.opcional || e.minimo !== undefined) || !!c.estructura?.partes.some(p => p.mejores);

/** Lo que se obtiene al poner `x` en todo lo pendiente (y aprobado en las conceptuales). */
function conEnTodo(c: Cursada, x: number, opcionales = false): Cursada {
  const evaluaciones = c.evaluaciones!.map(e => (e.conceptual ? { ...e, resultado: e.resultado ?? ('aprobado' as const) } : e.nota === null && (opcionales || !e.opcional) ? { ...e, nota: x } : { ...e }));
  const obligatorias = evaluaciones.filter(e => !e.conceptual && !e.opcional).length;
  for (let i = obligatorias; i < (c.criterio!.instancias ?? 0); i++) evaluaciones.push(ev(`extra${i}`, x));
  for (const p of c.estructura?.partes ?? []) if (!evaluaciones.some(e => e.parte === p.id)) evaluaciones.push(ev(`vacia-${p.id}`, x, { parte: p.id }));
  return { ...c, evaluaciones };
}

test('qué nota necesito: propiedad sobre cursadas al azar con las opciones nuevas', t => {
  let cursadas = 0;
  let casos = 0;
  const vistos = { numero: 0, alcanza: 0, 'no-alcanza': 0 };
  let conOpcional = 0;
  const vacia = (e: Evaluacion) => !!e.opcional && !e.conceptual && e.nota === null;
  for (let semilla = 1; cursadas < 900; semilla++) {
    const c = cursadaAlAzar(semilla);
    if (!usaNuevo(c)) continue;
    cursadas++;
    const necesarias = R.notasNecesarias(c);
    for (const e of c.evaluaciones!.filter(x => !x.conceptual && x.nota === null)) {
      for (const nivel of ['promocion', 'regular'] as const) {
        const v = necesarias.get(e.id)?.[nivel];
        if (v === undefined) continue;
        casos++;
        // Si la nota vale también para una opcional, «en todo lo que falta» la incluye
        const opcionales = c.evaluaciones!.some(o => vacia(o) && necesarias.get(o.id)?.[nivel] !== undefined);
        const estado = (x: number, con = opcionales) => R.resumenCursada(conEnTodo(c, x, con)).veredicto![nivel]!.estado;
        const donde = `semilla ${semilla}, ${e.id}, ${nivel}: ${String(v)}`;
        // Una opcional solo se pide cuando sin ella ni con 10 alcanza
        if (opcionales) {
          conOpcional++;
          assert.notEqual(estado(10, false), 'cumple', donde);
        }
        if (v === 'no-alcanza') assert.notEqual(estado(10, true), 'cumple', donde);
        else if (v === 'alcanza') assert.equal(estado(1), 'cumple', donde);
        else {
          assert.equal(typeof v, 'number', donde);
          assert.equal(estado(v as number), 'cumple', donde);
          assert.notEqual(estado(Math.round((v as number) * 100 - 1) / 100), 'cumple', donde);
        }
        vistos[typeof v === 'number' ? 'numero' : (v as 'alcanza' | 'no-alcanza')]++;
      }
    }
    // Un veredicto ya dado no se contradice
    const veredicto = R.resumenCursada(c).veredicto!;
    for (const nivel of ['promocion', 'regular'] as const) {
      const estado = veredicto[nivel]!.estado;
      if (estado === 'cumple') assert.equal(R.resumenCursada(conEnTodo(c, 10)).veredicto![nivel]!.estado, 'cumple', `semilla ${semilla} ${nivel}`);
      if (estado === 'no-cumple') assert.notEqual(R.resumenCursada(conEnTodo(c, 10, true)).veredicto![nivel]!.estado, 'cumple', `semilla ${semilla} ${nivel}`);
    }
  }
  t.diagnostic(`${cursadas} cursadas, ${casos} casos (${conOpcional} con opcional): ${JSON.stringify(vistos)}`);
  assert.ok(vistos.numero > 50 && vistos['no-alcanza'] > 50 && vistos.alcanza > 20 && conOpcional > 20, `${conOpcional} ${JSON.stringify(vistos)}`);
});

// ---------- Editor, sistemas e Inicio ----------

const LISTA = E.PARTE_LISTA;
const armar = (b: E.BorradorNotas, c: Cursada) => {
  const r = E.armar(b, c, undefined, nuevoId);
  assert.ok(r.ok, r.ok ? '' : r.error);
  return r.guardado;
};
const error = (b: E.BorradorNotas, c: Cursada) => {
  const r = E.armar(b, c, undefined, nuevoId);
  assert.ok(!r.ok, 'debería fallar');
  return r.error;
};
const lista = () => cursada({ evaluaciones: [ev('a', 7, { fecha: '2026-05-01' }), ev('b', null), conceptual('t', 'aprobado', { frena: 'promocion' }), ev('o', 5, { opcional: true }), ev('i', null, { minimo: 6 })] });

test('editor: sin tocar, guarda las opciones tal cual', () => {
  const c = lista();
  const g = armar(E.borradorDe(c), c);
  assert.equal(g.estructura, null);
  assert.deepEqual(g.evaluaciones, c.evaluaciones);
  const m = cursada({ estructura: unaParte(2), evaluaciones: c.evaluaciones!.map(e => ({ ...e, parte: 'p' })) });
  assert.deepEqual(armar(E.borradorDe(m), m).estructura, m.estructura);
});

test('editor: poner mínimo, opcional, frena y mejores; una lista con «mejores» queda como una parte sin mínimo', () => {
  const c = cursada({ evaluaciones: [ev('a', 7), ev('b', null), ev('o', null)] });
  let b = E.ponerMinimo(E.borradorDe(c), 'a', '6,5');
  b = E.ponerFrena(b, 'a', 'promocion');
  b = E.ponerOpcional(b, 'o', true);
  b = E.editarParte(b, LISTA, { mejores: '1' });
  const g = armar(b, c);
  assert.deepEqual(g.estructura!.partes.map(p => p.mejores), [1]);
  assert.equal(g.estructura!.sinMinimo, true);
  const parte = g.estructura!.partes[0]!.id;
  assert.deepEqual(g.evaluaciones, [ev('a', 7, { parte, minimo: 6.5, frena: 'promocion' }), ev('b', null, { parte }), ev('o', null, { parte, opcional: true })]);
  // sacar el mínimo también saca «si no llega»
  const sinMinimo = armar(E.ponerMinimo(b, 'a', ''), c).evaluaciones[0]!;
  assert.deepEqual(sinMinimo, ev('a', 7, { parte: sinMinimo.parte }));
  // una opcional no lleva mínimo
  assert.equal(armar(E.ponerOpcional(b, 'a', true), c).evaluaciones[0]!.minimo, undefined);
});

test('editor: mensajes de validación', () => {
  const c = cursada({ evaluaciones: [ev('a', 7), ev('b', null)] });
  const b = E.borradorDe(c);
  assert.equal(error(E.ponerMinimo(b, 'a', '11'), c), 'La nota mínima de «a» va de 1 a 10');
  assert.equal(error(E.editarParte(b, LISTA, { mejores: '1.5' }), c), '«Cuentan las mejores» es un número entero de 1 a 60');
  assert.equal(error(E.editarParte(E.repartir(b, LISTA), LISTA, { mejores: '1' }), c), '«Cuentan las mejores» no va con porcentajes');
  const o = E.ponerOpcional(b, 'b', true);
  assert.equal(error(E.editarItem(o, 'a', { peso: '100' }), c), 'Poné el porcentaje de cada opcional');
  assert.equal(error(E.ponerMinimo(o, 'b', '6'), c), '«b» es opcional: no lleva nota mínima');
});

test('editor: pasar a aprobado o desaprobado nunca borra una nota sin confirmar', () => {
  const c = cursada({ evaluaciones: [ev('a', 7, { minimo: 6 }), ev('r', 8, { tipo: 'recuperatorio', reemplazaA: 'a' }), conceptual('t', 'aprobado')] });
  const b = E.borradorDe(c);
  const no = E.ponerConceptual(b, 'a', true);
  assert.deepEqual(no.borrador, b);
  assert.equal(no.aviso, '«a» tiene nota cargada: si cambiás cómo se califica, se borra. Confirmalo para seguir.');
  assert.ok(E.ponerConceptual(b, 't', false).aviso);
  const si = E.ponerConceptual(b, 'a', true, { confirmado: true });
  assert.equal(si.aviso, undefined);
  assert.deepEqual(armar(si.borrador, c).evaluaciones.slice(0, 2), [conceptual('a'), conceptual('r', undefined, { tipo: 'recuperatorio', reemplazaA: 'a' })]);
  const vacia = E.borradorDe(cursada({ evaluaciones: [ev('v', null)] }));
  assert.equal(E.ponerConceptual(vacia, 'v', true).aviso, undefined);
});

test('editor: sumas y «Repartir» solo entre las obligatorias con número', () => {
  const c = cursada({ evaluaciones: [ev('a', null), ev('b', null), conceptual('t'), ev('o', null, { opcional: true })] });
  const b = E.repartir(E.borradorDe(c), LISTA);
  assert.deepEqual(b.items.map(x => x.peso), ['50', '50', '', '']);
  assert.equal(E.sumaDeParte(b, LISTA), 'Suman 100 %');
  assert.equal(E.sumaDeParte(E.editarItem(b, 'o', { peso: '20' }), LISTA), 'Suman 100 %');
});

test('editor: mover, duplicar, cambiar de parte, sacar y quitar parte conservan las opciones y lo cargado', () => {
  const estructura = { partes: [{ id: 'p', nombre: 'P', peso: 1 }, { id: 'q', nombre: 'Q', peso: 1 }] };
  const c = cursada({ estructura, evaluaciones: [enP('a', 8, { minimo: 6, frena: 'promocion' }), conceptual('t', 'aprobado', { parte: 'p' })] });
  const b = E.borradorDe(c);
  const copia = E.duplicar(E.duplicar(b, 't', () => 'dt'), 'a', () => 'da').items.map(x => x.e);
  assert.deepEqual(copia.find(e => e.id === 'dt'), { ...conceptual('t', undefined, { parte: 'p' }), id: 'dt', nombre: 't 2' });
  assert.deepEqual(copia.find(e => e.id === 'da'), { ...enP('a', null, { minimo: 6, frena: 'promocion' }), id: 'da', nombre: 'a 2' });
  assert.equal(armar(E.cambiarDeParte(b, 'a', 'q'), c).evaluaciones[0]!.minimo, 6);
  const sacada = E.sacar(b, 't');
  assert.match(sacada.aviso!, /quedó «sin parte»/);
  assert.equal(E.sueltas(sacada.borrador)[0]!.e.resultado, 'aprobado');
  assert.equal(E.quitarParte(b, 'p').conNota, 2);
});

test('sistemas propios, otra materia y plantillas conservan las reglas y nunca copian lo cargado', () => {
  const origen = cursada({ criterio: prom, estructura: unaParte(2), evaluaciones: [conceptual('TP', 'aprobado', { parte: 'p', frena: 'promocion' }), enP('I', 9, { minimo: 6, fecha: '2026-05-01' }), enP('O', 10, { opcional: true })] });
  const forma = {
    partes: [{ nombre: 'P', peso: 1, mejores: 2 }],
    evaluaciones: [{ nombre: 'TP', tipo: 'parcial', parte: 0, conceptual: true, frena: 'promocion' }, { nombre: 'I', tipo: 'parcial', parte: 0, minimo: 6 }, { nombre: 'O', tipo: 'parcial', parte: 0, opcional: true }],
  };
  assert.deepEqual(formaDeCursada(origen), forma);
  const s = sistemaDeCursada(origen, 'S', 's')!;
  const r = aplicarSistema(cursada(), s, nuevoId);
  assert.equal(r.estructura!.partes[0]!.mejores, 2);
  assert.deepEqual(r.evaluaciones.map(e => [e.nota, e.resultado, e.fecha, e.conceptual, e.minimo, e.opcional]), [[null, undefined, undefined, true, undefined, undefined], [null, undefined, undefined, undefined, 6, undefined], [null, undefined, undefined, undefined, undefined, true]]);
  // una nota cargada con el mismo nombre no se vuelve conceptual: quedan las dos
  const con = aplicarSistema(cursada({ evaluaciones: [ev('TP', 7)] }), s, nuevoId);
  assert.equal(con.evaluaciones.filter(e => e.nombre === 'TP').length, 2);
  assert.ok(con.evaluaciones.some(e => e.nombre === 'TP' && e.nota === 7 && !e.conceptual));
  assert.equal(crearBackup(datos(guardada(A.usarSistemaNotas(datos(cursada()), 'fisica-1', '2026-1C', s, nuevoId)))).schemaVersion, 3);
  assert.deepEqual(aplicarPlantilla('lista', [ev('a', 7, { minimo: 6 })], nuevoId).evaluaciones[0]!.minimo, 6);
});

test('Inicio no dice «promoción» con algo desaprobado', () => {
  const c = cursada({ criterio: cada86, evaluaciones: [ev('a', 9), conceptual('t', 'desaprobado')] });
  assert.equal(estadoEnCurso({ cursada: c, porCerrar: null }).etiqueta, '1 sin aprobar');
  const min = cursada({ criterio: cada86, evaluaciones: [ev('a', 9, { minimo: 10, frena: 'promocion' })] });
  assert.equal(estadoEnCurso({ cursada: min, porCerrar: null }).etiqueta, 'Nota de regular');
  assert.equal(resumenCorto(cursada({ evaluaciones: [conceptual('t', 'aprobado')] })), null);
});

test('mejores N: no cumple si una nota que falta puede desplazar a una eximida por su mínimo y no llegar a «cada nota»', () => {
  const de = (b: number | null) => ({ estructura: unaParte(1), criterio: cada86, evaluaciones: [enP('a', 5, { minimo: 4 }), enP('b', b)] });
  assert.deepEqual(estados(de(null)), ['pendiente', 'pendiente']);
  assert.deepEqual(estados(de(5.5)), ['no-cumple', 'no-cumple']);
  assert.deepEqual(R.notasNecesarias(de(null)).get('b'), { promocion: 8, regular: 6 });
});
