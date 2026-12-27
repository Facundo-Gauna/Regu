// El enlace para compartir cómo se califica: lo que viaja, lo que nunca viaja y lo que se rechaza.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as A from '../src/datos/acciones.ts';
import * as E from '../src/vista/editor-notas.ts';
import * as L from '../src/vista/enlace-notas.ts';
import { notasNecesarias, resumenCursada } from '../src/vista/resumen-cursada.ts';
import { SISTEMAS_GENERICOS } from '../src/vista/sistemas.ts';
import { enlaces, parseRuta } from '../src/vista/rutas.ts';
import type { Cursada, Evaluacion, ReglaCursada } from '../src/motor/tipos.ts';
import { usuario } from './ayuda.ts';
import { encode } from 'uqr';
import { huella } from '../src/vista/enlace-regla.ts';
import { qrDe } from '../src/vista/qr.ts';

const ID = 'analisis-matematico-1';
let n = 0;
const nuevoId = () => `id-${++n}`;
const vacia = (): Cursada => ({ id: '2026-1C', ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando' });

const armado = (c: Cursada, regla?: ReglaCursada) => {
  const r = L.armarEnlace(c, 'Análisis Matemático I', ID, regla);
  assert.ok(r.ok, r.ok ? '' : r.error);
  return r;
};
const leido = (s: string) => {
  const r = L.leerEnlace(s);
  assert.ok(r.ok, r.ok ? '' : r.error);
  return r.compartido;
};
/** Lo que queda en la cursada del que recibe, por el mismo camino que la pantalla. */
function recibir(c: Cursada, s: string, regla?: ReglaCursada): Cursada {
  const x = leido(s);
  const b = E.aplicarPartida(E.borradorDe(c), c, L.partidaDeEnlace(x, regla, x.materiaId), nuevoId);
  const r = E.armar(b, c, regla, nuevoId, ID);
  assert.ok(r.ok, r.ok ? '' : r.error);
  return r.previa;
}
const b64 = (bytes: string | Uint8Array) => Buffer.from(bytes).toString('base64url');
const de = (payload: unknown) => b64(JSON.stringify(payload));
const textoDe = (s: string) => Buffer.from(s, 'base64url').toString('utf8');

const conGenerico = (i = 0): Cursada => {
  const d = A.usarSistemaNotas(A.agregarCursada(usuario([]), ID, { ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando' }), ID, '2026-1C', SISTEMAS_GENERICOS[i]!, nuevoId);
  return d.materias[0]!.cursadas[0]!;
};

// ---------- Ida y vuelta ----------

/** Azar repetible: si falla, la semilla dice cuál. */
function azar(semilla: number) {
  // Se revuelve la semilla: con una chica, los primeros números saldrían siempre cerca de cero
  let s = (semilla * 2654435761) % 2147483647 || 1;
  const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 4; i++) r();
  const entre = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  return { r, entre, si: (p: number) => r() < p };
}

/** Una cursada como las que arma «Personalizar mis notas»: válida por construcción. */
function alAzar(semilla: number): Cursada {
  const { r, entre, si } = azar(semilla);
  const conPartes = si(0.6);
  const partes = conPartes ? Array.from({ length: entre(1, 4) }, (_, i) => ({ id: `parte-${i}`, nombre: `Parte ${i + 1}`, peso: entre(1, 3) })) : [];
  const evaluaciones: Evaluacion[] = [];
  const armarItems = (parte?: (typeof partes)[number] & { mejores?: number }) => {
    const cuantas = entre(2, 5);
    const porcentajes = !!parte && si(0.4);
    for (let i = 0; i < cuantas; i++) {
      const e: Evaluacion = { id: `e${evaluaciones.length}`, nombre: `Nota ${evaluaciones.length + 1}`, tipo: si(0.5) ? 'parcial' : 'tp', nota: null, ...(parte ? { parte: parte.id } : {}) };
      // La primera siempre es obligatoria y con número
      if (i && si(0.15)) e.conceptual = true;
      else if (i && si(0.15)) e.opcional = true;
      else if (si(0.2)) e.minimo = entre(4, 8);
      if ((e.conceptual || e.minimo !== undefined) && si(0.4)) e.frena = 'promocion';
      evaluaciones.push(e);
    }
    const propias = evaluaciones.filter(e => e.parte === parte?.id && !e.conceptual);
    if (porcentajes) {
      const obligatorias = propias.filter(e => !e.opcional);
      const cada = Math.floor(10000 / obligatorias.length) / 100;
      obligatorias.forEach((e, i) => (e.peso = i === obligatorias.length - 1 ? Math.round((100 - cada * i) * 100) / 100 : cada));
      for (const e of propias.filter(e => e.opcional)) e.peso = 10;
    } else if (parte && si(0.3)) {
      const m = propias.filter(e => !e.opcional).length;
      if (m >= 2) parte.mejores = entre(1, m - 1);
    }
  };
  if (conPartes) partes.forEach(armarItems);
  else armarItems();
  const promocion = entre(6, 9);
  const condicion = (v: number) => {
    const modo = r();
    return { ...(modo < 0.66 ? { cadaInstanciaMin: v } : {}), ...(modo >= 0.33 ? { promedioMin: v } : {}) };
  };
  const criterio = si(0.7) ? { promocion: condicion(promocion), regular: condicion(entre(4, promocion)), ...(!conPartes && si(0.5) ? { instancias: entre(2, 8) } : {}) } : undefined;
  return {
    ...vacia(),
    evaluaciones,
    ...(conPartes ? { estructura: { partes, ...(si(0.4) ? { minimoParte: entre(4, 7) } : si(0.4) ? { sinMinimo: true } : {}) } } : {}),
    ...(criterio ? { criterio } : {}),
  };
}

/** Las mismas notas, por nombre, en las dos cursadas. */
function cargarNotas(c: Cursada, semilla: number): Cursada {
  return {
    ...c,
    evaluaciones: (c.evaluaciones ?? []).map(e => {
      const { r, entre } = azar(semilla * 1000 + Number(e.nombre.replace(/\D/g, '') || 0) * 77 + e.nombre.length + 1);
      for (let i = 0; i < 5; i++) r();
      if (r() < 0.3) return e;
      return e.conceptual ? { ...e, resultado: r() < 0.8 ? 'aprobado' as const : 'desaprobado' as const } : { ...e, nota: entre(3, 10) };
    }),
  };
}

function loQueDice(c: Cursada, regla?: ReglaCursada) {
  const x = resumenCursada(c, regla, ID);
  const nombre = (id: string) => c.evaluaciones!.find(e => e.id === id)?.nombre;
  return {
    total: x.total === null ? null : Math.round(x.total * 1e6) / 1e6,
    promocion: x.veredicto?.promocion?.estado,
    regular: x.veredicto?.regular?.estado,
    faltan: [...notasNecesarias(c, regla, ID)].map(([id, v]) => [nombre(id), v]).sort(),
  };
}

test('ida y vuelta: quien recibe tiene la misma regla y los mismos veredictos que quien comparte', () => {
  for (let semilla = 1; semilla <= 200; semilla++) {
    const enviada = alAzar(semilla);
    const s = armado(enviada).s;
    assert.match(s, /^[A-Za-z0-9_-]+$/);
    const recibida = recibir(vacia(), s);
    for (const carga of [1, 2, 3]) {
      assert.deepEqual(loQueDice(cargarNotas(recibida, semilla + carga)), loQueDice(cargarNotas(enviada, semilla + carga)), `semilla ${semilla}, carga ${carga}`);
    }
  }
});

test('ida y vuelta: con cada regla de cátedra, sola o con su estructura, sale el mismo veredicto', () => {
  const reglas: ReglaCursada[] = ['isi-2026', 'isi-2008-2026', 'electronica-2026']
    .flatMap(a => JSON.parse(readFileSync(`datos/reglas/utn-frvm-${a}.json`, 'utf8')).reglas);
  let conEstructura = 0;
  for (const [i, regla] of reglas.entries()) {
    let d = A.agregarCursada(usuario([]), ID, { ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando' });
    d = A.usarEstructuraDeRegla(d, ID, '2026-1C', regla, nuevoId);
    let enviada = d.materias[0]!.cursadas[0]!;
    if (regla.tipo === 'partes' && enviada.estructura) conEstructura++;
    else if (regla.tipo === 'puntos' && enviada.estructura) {
      conEstructura++;
      enviada = { ...enviada, evaluaciones: [1, 2, 3].map(k => ({ id: `p${k}`, nombre: `Nota ${k}`, tipo: 'otra' as const, nota: null, parte: 'puntos', peso: 30 })) };
    } else enviada = { ...enviada, evaluaciones: [1, 2].map(k => ({ id: `l${k}`, nombre: `Parcial ${k}`, tipo: 'parcial' as const, nota: null })) };
    const recibida = recibir(vacia(), armado(enviada, regla).s, regla);
    for (const carga of [1, 2, 3]) {
      assert.deepEqual(loQueDice(cargarNotas(recibida, i + carga), regla), loQueDice(cargarNotas(enviada, i + carga), regla), `${regla.materiaId} (${regla.tipo}), carga ${carga}`);
    }
  }
  assert.ok(conEstructura > 0);
});

// ---------- Lo privado ----------

test('privacidad: ni notas, resultados, fechas, ids, horarios, perfil ni recuperatorios van en el enlace', () => {
  const c = {
    id: 'PRIV-cursada', ciclo: 2931, cuatrimestre: '2C', resultado: 'cursando', fechaResultado: '2931-01-02', enEspera: '2931-03-04',
    horarios: [{ dia: 'lun', inicio: '23:47', fin: '23:59', aula: 'PRIV-aula' }],
    estructura: { partes: [{ id: 'PRIV-parte', nombre: 'Teoría', peso: 1 }] },
    criterio: { promocion: { cadaInstanciaMin: 7 }, regular: { cadaInstanciaMin: 6 } },
    umbrales: { promocion: 7, regular: 6 },
    evaluaciones: [
      { id: 'PRIV-e1', nombre: 'Parcial 1', tipo: 'parcial', nota: 9.87, fecha: '2931-05-06', parte: 'PRIV-parte' },
      { id: 'PRIV-e2', nombre: 'Coloquio', tipo: 'otra', nota: null, conceptual: true, resultado: 'desaprobado', fecha: '2931-07-08', parte: 'PRIV-parte' },
      { id: 'PRIV-e3', nombre: 'PRIV-recu', tipo: 'recuperatorio', nota: 8.76, reemplazaA: 'PRIV-e1', parte: 'PRIV-parte' },
      { id: 'PRIV-e4', nombre: 'PRIV-recu-suelto', tipo: 'recuperatorio', nota: null, parte: 'PRIV-parte', opcional: true },
      { id: 'PRIV-e5', nombre: 'PRIV-sin-parte', tipo: 'otra', nota: 6.54 },
    ],
  } as unknown as Cursada;
  const plano = textoDe(armado(c).s);
  for (const marca of ['PRIV', '9.87', '8.76', '6.54', '9,87', '2931', '23:47', '23:59', 'desaprobado', 'utn-frvm', 'recu']) {
    assert.ok(!plano.includes(marca), `${marca} en ${plano}`);
  }
  assert.ok(plano.includes('Parcial 1') && plano.includes('Coloquio'));
});

// ---------- Lo hostil ----------

const bueno = [1, 'Álgebra', ID, [], [['Parcial 1'], ['Parcial 2']], 0, [8, 0, 6, 0], 0];
const con = (i: number, v: unknown) => bueno.map((x, k) => (k === i ? v : x));

test('hostil: un enlace roto o inventado se rechaza entero, sin excepciones', () => {
  assert.equal(L.leerEnlace(de(bueno)).ok, true);
  const s = armado(conGenerico()).s;
  const malos: Record<string, string> = {
    vacío: '', 'no es base64': '¡hola!', 'con relleno': `${de(bueno)}==`, truncado: s.slice(0, -7), 'un solo carácter': 'a',
    'no es JSON': b64('hola'), 'UTF-8 inválido': b64(new Uint8Array([0x5b, 0x22, 0xff, 0xfe, 0x22, 0x5d])),
    objeto: de({ v: 1 }), número: de(1), nulo: de(null), 'versión rara': de(con(0, '2')), 'versión 0': de(con(0, 0)), 'falta un campo': de(bueno.slice(0, 7)), 'sobra un campo': de([...bueno, 1]),
    'nombre no texto': de(con(1, 5)), 'nombre vacío': de(con(1, '  ')), 'nombre larguísimo': de(con(1, 'x'.repeat(81))), 'materia rara': de(con(2, '../x')), 'materia con mayúsculas': de(con(2, '__proto__')),
    'partes no lista': de(con(3, {})), 'evaluaciones no lista': de(con(4, 'x')), 'sin nada': de(con(4, [])),
    'evaluación objeto': de(con(4, [{ nombre: 'x' }])), '__proto__': b64(`[1,"a","${ID}",[],[{"__proto__":{"nombre":"x"}}],0,0,0]`),
    'nombre de evaluación no texto': de(con(4, [[1]])), 'nombre con control': de(con(4, [['a\u0000b']])), 'nombre que da vuelta el texto': de(con(4, [['a\u202eb']])), 'medio carácter': b64(`[1,"a","${ID}",[],[["\\ud800"]],0,0,0]`),
    'tipo recuperatorio': de(con(4, [['a', 3]])), 'parte sin partes': de(con(4, [['a', 0, 0]])), 'porcentaje sin partes': de(con(4, [['a', 0, -1, 50]])),
    'número enorme': b64(`[1,"a","${ID}",[["P",1e999]],[["a",0,0]],0,[0,8,0,6],0]`), 'peso texto': de(con(3, [['P', '1']])), 'peso negativo': de([1, 'a', ID, [['P', -1]], [['a', 0, 0]], 0, [0, 8, 0, 6], 0]),
    'NaN': b64(`[1,"a","${ID}",[],[["a",0,-1,0,0,NaN]],0,0,0]`), 'flags raros': de(con(4, [['a', 0, -1, 0, 8]])), 'mínimo 11': de(con(4, [['a', 0, -1, 0, 0, 11]])),
    'opcional con mínimo': de(con(4, [['a'], ['b', 0, -1, 0, 2, 6]])), 'parte inexistente': de([1, 'a', ID, [['P', 1]], [['a', 0, 1]], 0, [0, 8, 0, 6], 0]), 'sin parte': de([1, 'a', ID, [['P', 1]], [['a']], 0, [0, 8, 0, 6], 0]),
    'no suman 100': de([1, 'a', ID, [['P', 1]], [['a', 0, 0, 30], ['b', 0, 0, 30]], 0, [0, 8, 0, 6], 0]), 'mejores con porcentajes': de([1, 'a', ID, [['P', 1, 1]], [['a', 0, 0, 50], ['b', 0, 0, 50]], 0, [0, 8, 0, 6], 0]),
    'mejores 61': de([1, 'a', ID, [['P', 1, 61]], [['a', 0, 0]], 0, [0, 8, 0, 6], 0]), 'puntos acompañados': de([1, 'a', ID, [['P', 1, 0, -1], ['Q', 1]], [['a', 0, 0], ['b', 0, 1]], 0, [0, 8, 0, 6], 0]),
    'mínimo por parte sin partes': de(con(5, 6)), 'mínimo por parte 12': de([1, 'a', ID, [['P', 1]], [['a', 0, 0]], 12, [0, 8, 0, 6], 0]),
    'regular pide más': de(con(6, [6, 0, 8, 0])), 'criterio sin regular': de(con(6, [8, 0, 0, 0])), 'criterio 20': de(con(6, [20, 0, 6, 0])), 'instancias 61': de(con(6, [8, 0, 6, 0, 61])), 'criterio texto': de(con(6, ['8', 0, 6, 0])),
    'regla rara': de(con(7, 'NO VA')), 'regla con criterio propio': de(con(7, 'abc')), 'partes propias sin criterio': de([1, 'a', ID, [['P', 1]], [['a', 0, 0]], 0, 0, 0]),
    'partes de cátedra sin regla': de([1, 'a', ID, [['P', 1, 0, 1]], [['a', 0, 0]], 0, 0, 0]), 'origen raro': de(con(6, [8, 0, 6, 0, 0, 3])),
    '13 partes': de([1, 'a', ID, Array.from({ length: 13 }, (_, i) => [`P${i}`, 1]), [['a', 0, 0]], 0, [0, 8, 0, 6], 0]),
    '61 evaluaciones': de(con(4, Array.from({ length: 61 }, (_, i) => [`E${i}`]))),
    '10.000 evaluaciones': de(con(4, Array.from({ length: 10_000 }, (_, i) => [`E${i}`]))),
    'textos enormes': de(con(1, 'x'.repeat(5_000_000))), 'anidado': b64('['.repeat(20_000) + ']'.repeat(20_000)),
  };
  const t0 = performance.now();
  for (const [que, texto] of Object.entries(malos)) {
    const r = L.leerEnlace(texto);
    assert.deepEqual(r, { ok: false, error: L.ENLACE_INVALIDO }, que);
  }
  assert.ok(performance.now() - t0 < 1500, `tardó ${performance.now() - t0} ms`);
});

test('hostil: una versión más nueva pide actualizar', () => {
  assert.deepEqual(L.leerEnlace(de([2, 'lo que sea'])), { ok: false, error: L.ENLACE_NUEVO });
});

test('hostil: el HTML en un nombre queda como texto', () => {
  const x = leido(de(con(4, [['<img src=x onerror=alert(1)>']])));
  assert.equal(x.evaluaciones[0]!.nombre, '<img src=x onerror=alert(1)>');
});

test('compartir: lo que no se podría leer no se arma, y se dice por qué', () => {
  const c = conGenerico();
  const largo = L.armarEnlace({ ...c, evaluaciones: [{ ...c.evaluaciones![0]!, nombre: 'x'.repeat(81) }] }, 'A', ID);
  assert.ok(!largo.ok && /80/.test(largo.error));
  assert.equal(L.armarEnlace(vacia(), 'A', ID).ok, false);
});

test('pegar: se encuentra el enlace dentro de un mensaje; otra cosa no', () => {
  const s = de(bueno);
  assert.equal(L.enlaceEn(`  Mirá: https://regu.app/regu-demo/#/usar?s=${s} \n`), s);
  assert.equal(L.enlaceEn('https://regu.app/#/materias'), null);
  assert.equal(L.enlaceEn(''), null);
});

// ---------- Rutas ----------

test('rutas: #/usar?s=… lleva el enlace; sin él queda vacío', () => {
  assert.equal(enlaces.usar('Ab_-9'), '#/usar?s=Ab_-9');
  assert.deepEqual(parseRuta('#/usar?s=Ab_-9'), { nombre: 'usar', s: 'Ab_-9' });
  assert.deepEqual(parseRuta('#/usar'), { nombre: 'usar', s: '' });
});

// ---------- Recibir ----------

test('recibir: las notas y las fechas que había se conservan y el resto de la regla es la del enlace', () => {
  const c: Cursada = {
    ...vacia(),
    evaluaciones: [
      { id: 'a', nombre: 'parcial 1', tipo: 'parcial', nota: 9, minimo: 9 },
      { id: 'b', nombre: 'Informe', tipo: 'tp', nota: 4 },
      { id: 'c', nombre: 'Coloquio', tipo: 'otra', nota: null, fecha: '2026-12-01' },
      { id: 'd', nombre: 'Vacía de antes', tipo: 'otra', nota: null },
    ],
  };
  const antes = structuredClone(c);
  const enviada: Cursada = { ...vacia(), evaluaciones: [{ id: 'x', nombre: 'Parcial 1', tipo: 'parcial', nota: null, parte: 'q' }, { id: 'y', nombre: 'Parcial 2', tipo: 'parcial', nota: null, parte: 'q' }], estructura: { partes: [{ id: 'q', nombre: 'Teoría', peso: 1 }], minimoParte: 7 } };
  const r = recibir(c, armado(enviada).s);
  assert.deepEqual(c, antes, 'no toca la cursada de la que parte');
  const por = (nombre: string) => r.evaluaciones!.find(e => e.nombre === nombre);
  assert.equal(por('parcial 1')!.nota, 9);
  assert.equal(por('parcial 1')!.minimo, undefined);
  assert.equal(r.estructura!.minimoParte, 7);
  assert.equal(por('Informe')!.nota, 4);
  assert.equal(por('Informe')!.parte, undefined, 'lo que no está en el enlace queda sin parte: no cambia la regla');
  assert.equal(por('Coloquio')!.fecha, '2026-12-01');
  assert.equal(por('Vacía de antes'), undefined);
  assert.equal(por('Parcial 2')!.nota, null);
});

test('recibir: guardar como sistema propio usa un id nuevo y no pisa los que hay', () => {
  const x = leido(armado(conGenerico()).s);
  let d = usuario([]);
  d = A.guardarSistemaNotas(d, L.sistemaDeEnlace(x, nuevoId())!);
  d = A.guardarSistemaNotas(d, L.sistemaDeEnlace(x, nuevoId())!);
  assert.equal(d.sistemasNotas!.length, 2);
  assert.notEqual(d.sistemasNotas![0]!.id, d.sistemasNotas![1]!.id);
  assert.deepEqual(d.sistemasNotas![0]!.criterio, SISTEMAS_GENERICOS[0]!.criterio);
  assert.equal(L.sistemaDeEnlace({ ...x, criterio: undefined }, 'z'), null);
});

// ---------- QR ----------

test('QR: el trazo tiene exactamente los módulos negros de la librería, con margen; si no entra, no hay QR', () => {
  const url = `https://regu.app/#/usar?s=${armado(conGenerico()).s}`;
  const { data, size } = encode(url, { ecc: 'L', boostEcc: true, border: 4 });
  const qr = qrDe(url, encode)!;
  assert.equal(qr.lado, size);
  const negros = data.map(fila => fila.map(() => false));
  for (const [, x, y, largo] of qr.trazo.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) for (let i = 0; i < Number(largo); i++) negros[Number(y)]![Number(x) + i] = true;
  assert.deepEqual(negros, data);
  assert.ok(data[3]!.every(v => !v) && data[4]!.some(v => v));
  // Versión 17 como mucho (93 módulos con el margen)
  assert.ok(qrDe('a'.repeat(600), encode)!.lado <= 93);
  assert.equal(qrDe('a'.repeat(700), encode), null);
});

// ---------- G10: ante la duda, quien recibe nunca ve «cumplís» antes ----------

const reglasDeAqui: ReglaCursada[] = JSON.parse(readFileSync('datos/reglas/utn-frvm-isi-2026.json', 'utf8')).reglas;
const reglaDeLa = (materiaId: string) => reglasDeAqui.find(r => r.materiaId === materiaId)!;
const notas = (c: Cursada, valores: Record<string, number>): Cursada => ({ ...c, evaluaciones: c.evaluaciones!.map(e => (valores[e.nombre] === undefined ? e : { ...e, nota: valores[e.nombre]! })) });
const niveles = (c: Cursada, regla?: ReglaCursada, materiaId = ID) => {
  const v = resumenCursada(c, regla, materiaId).veredicto;
  return [v?.promocion?.estado, v?.regular?.estado];
};
const ev = (id: string, nombre: string, mas: Partial<Evaluacion> = {}): Evaluacion => ({ id, nombre, tipo: 'parcial', nota: null, ...mas });
/** Como la pantalla de recibir: con la regla solo si es la misma materia. null si no se puede usar. */
function usar(mia: Cursada, s: string, materiaId = ID, regla?: ReglaCursada): Cursada | null {
  const x = leido(s);
  const p = L.partidaDeEnlace(x, materiaId === x.materiaId ? regla : undefined, materiaId);
  const inicial = E.borradorDe(mia);
  if (E.motivoEnlace(inicial, mia, p)) return null;
  const r = E.armar(E.aplicarPartida(inicial, mia, p, nuevoId), mia, regla, nuevoId, materiaId);
  assert.ok(r.ok, r.ok ? '' : r.error);
  return r.previa;
}

test('G10a: una obligatoria sin parte que frena impide armar el enlace y se dice cuál; lo demás que no viaja se nombra', () => {
  const base = (e: Partial<Evaluacion>): Cursada => ({ ...vacia(), estructura: { partes: [{ id: 't', nombre: 'Teoría', peso: 1 }], sinMinimo: true }, criterio: { promocion: { cadaInstanciaMin: 6 }, regular: { cadaInstanciaMin: 6 } }, evaluaciones: [ev('a', 'Parcial', { parte: 't' }), ev('b', 'Laboratorio', e)] });
  for (const e of [{ conceptual: true as const }, { minimo: 8 }]) {
    const r = L.armarEnlace(base(e), 'A', ID);
    assert.ok(!r.ok && /«Laboratorio».*parte/.test(r.error), JSON.stringify(r));
  }
  assert.deepEqual(L.noViajan(base({})), ['Laboratorio']);
  assert.equal(L.armarEnlace(base({}), 'A', ID).ok, true);
});

test('G10b: lo que el enlace no nombra queda sin parte con sus reglas, y si frenaba sigue frenando', () => {
  const mia: Cursada = { ...vacia(), evaluaciones: [ev('a', 'Lab obligatorio', { conceptual: true, resultado: 'desaprobado' })] };
  const enviada: Cursada = { ...vacia(), evaluaciones: [ev('x', 'Parcial', { parte: 'q' })], estructura: { partes: [{ id: 'q', nombre: 'Teoría', peso: 1 }] } };
  const r = usar(mia, armado(enviada).s)!;
  const lab = r.evaluaciones!.find(e => e.nombre === 'Lab obligatorio')!;
  assert.deepEqual([lab.parte, lab.opcional, lab.resultado], [undefined, undefined, 'desaprobado']);
  assert.deepEqual(niveles(notas(r, { Parcial: 10 })), ['no-cumple', 'no-cumple']);
});

test('G10c: en una lista con cantidad de notas, las que ya tenías suman a esa cantidad', () => {
  const criterio = { promocion: { promedioMin: 8 }, regular: { promedioMin: 6 }, instancias: 2 };
  const enviada: Cursada = { ...vacia(), evaluaciones: [ev('x', 'Parcial 1'), ev('y', 'Parcial 2')], criterio };
  const r = usar({ ...vacia(), evaluaciones: [ev('a', 'TP viejo', { nota: 9 })] }, armado(enviada).s)!;
  assert.equal(r.criterio!.instancias, 3);
  assert.deepEqual(niveles(notas(r, { 'Parcial 1': 9 })), ['pendiente', 'pendiente']);
});

test('G10d: las partes de la regla de una cátedra solo se usan donde está esa misma regla', () => {
  for (const materia of ['algoritmos-estructuras-datos', 'paradigmas-programacion', 'algebra-geometria-analitica']) {
    const regla = reglaDeLa(materia);
    let c = A.usarEstructuraDeRegla(A.agregarCursada(usuario([]), ID, { ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando' }), ID, '2026-1C', regla, nuevoId).materias[0]!.cursadas[0]!;
    if (regla.tipo === 'puntos') c = { ...c, evaluaciones: [ev('p', 'Integrador', { parte: 'puntos', peso: 100 })] };
    // Lo que fijó la persona no se usa con la regla de la cátedra: tampoco viaja
    c = { ...c, criterio: { promocion: { promedioMin: 2 }, regular: { promedioMin: 2 } } };
    const r = L.armarEnlace(c, 'Nombre', materia, regla);
    assert.ok(r.ok, r.ok ? '' : r.error);
    assert.equal(r.compartido.criterio, undefined);
    assert.equal(L.sistemaDeEnlace(r.compartido, 'z'), null);
    assert.equal(usar(vacia(), r.s, 'fisica-1', reglaDeLa('fisica-1')), null, 'otra materia');
    assert.equal(usar(vacia(), r.s, materia, undefined), null, 'un ciclo sin la regla');
    assert.equal(usar(vacia(), r.s, materia, { ...regla, promocion: { ...regla.promocion, puntosMin: 1, promedioMin: 1 } }), null, 'otra regla');
    assert.ok(usar(vacia(), r.s, materia, regla), materia);
  }
  const sinRegla = { ...vacia(), evaluaciones: [ev('p', 'Integrador', { parte: 'puntos', peso: 100 })], estructura: { partes: [{ id: 'puntos', nombre: 'Puntos', peso: 1 }], sinMinimo: true as const } };
  const r = L.armarEnlace(sinRegla, 'A', ID);
  assert.ok(!r.ok && /puntos/.test(r.error), JSON.stringify(r));
});

test('G10c: un recuperatorio de una que el enlace nombra no pide una nota más', () => {
  const enviada: Cursada = { ...vacia(), criterio: { promocion: { cadaInstanciaMin: 8 }, regular: { cadaInstanciaMin: 6 }, instancias: 2 }, evaluaciones: [ev('x', 'Parcial 1'), ev('y', 'Parcial 2')] };
  const mia: Cursada = { ...vacia(), evaluaciones: [ev('a', 'Parcial 1', { nota: 3 }), ev('r', 'Recu', { tipo: 'recuperatorio', nota: 9, reemplazaA: 'a' })] };
  const r = usar(mia, armado(enviada).s)!;
  assert.equal(r.criterio!.instancias, 2);
  assert.equal(niveles(notas(r, { 'Parcial 2': 9 }))[0], 'cumple');
});

test('G10d: un enlace armado a mano con la huella correcta y partes que la regla no tiene se rechaza sin romper', () => {
  for (const materia of ['algebra-geometria-analitica', 'algoritmos-estructuras-datos']) {
    const regla = reglaDeLa(materia);
    for (const partes of [[['A', 1, 0, 12]], [['A', 1, 0, 1]], [['A', 1, 0, -1]], [['A', 1, 0, 1], ['B', 1, 0, 9]]]) {
      if (regla.tipo === 'puntos' && partes[0]![3] === -1) continue;
      const s = de([1, 'M', materia, partes, partes.map((_, i) => [`x${i}`, 0, i]), 0, 0, huella(regla)]);
      assert.ok(L.leerEnlace(s).ok, 'se lee: recién al usarlo se conoce la regla');
      assert.equal(usar(vacia(), s, materia, regla), null, JSON.stringify([materia, partes]));
    }
  }
});

test('G10e: lo que se calcula por defecto también viaja; el «más de 8» de la regla va como 8,01', () => {
  const enviada: Cursada = { ...vacia(), evaluaciones: [ev('x', 'Parcial', { parte: 'q' })], estructura: { partes: [{ id: 'q', nombre: 'Teoría', peso: 1 }] } };
  // Sin regla a mano, Inglés (no es básica) calcula con 8 y 6; Física, con 7 y 6
  const a = L.armarEnlace(enviada, 'A', 'ingles-1');
  assert.ok(a.ok);
  assert.deepEqual([a.compartido.criterio, a.compartido.origen], [{ promocion: { promedioMin: 8 }, regular: { promedioMin: 6 } }, 'sin-confirmar']);
  const r = usar(vacia(), a.s, 'fisica-1')!;
  assert.equal(niveles(notas(r, { Parcial: 7.5 }), undefined, 'fisica-1')[0], 'no-cumple');

  const regla = reglaDeLa('arquitectura-computadoras');
  const lista: Cursada = { ...vacia(), evaluaciones: [ev('x', 'Parcial')] };
  for (const c of [lista, enviada]) {
    const a = L.armarEnlace(c, 'Arqui', regla.materiaId, regla);
    assert.ok(a.ok, a.ok ? '' : a.error);
    assert.equal(a.compartido.origen, 'catedra');
    assert.equal(a.compartido.criterio!.promocion.promedioMin, 8.01);
    const otra = usar(vacia(), a.s, 'ingles-1')!;
    assert.notEqual(niveles(notas(otra, { Parcial: 8 }), undefined, 'ingles-1')[0], 'cumple');
    // En la misma materia vale la regla de acá
    assert.equal(usar(vacia(), a.s, regla.materiaId, regla)!.criterio, undefined);
  }
  assert.equal(leido(armado(lista).s).criterio, undefined, 'una lista sin forma de aprobar sigue sin decirla');
});

test('G10e: las notas de referencia más bajas de quien recibe no reemplazan a las que viajan', () => {
  const partes: Cursada = { ...vacia(), evaluaciones: [ev('x', 'Parcial', { parte: 'q' })], estructura: { partes: [{ id: 'q', nombre: 'Teoría', peso: 1 }] } };
  const lista: Cursada = { ...vacia(), evaluaciones: [ev('x', 'Parcial')] };
  const deNotas = reglaDeLa('arquitectura-computadoras');
  for (const [c, materia, regla] of [[partes, 'ingles-1', undefined], [partes, deNotas.materiaId, deNotas], [lista, deNotas.materiaId, deNotas]] as const) {
    const a = L.armarEnlace(c, 'A', materia, regla);
    assert.ok(a.ok, a.ok ? '' : a.error);
    const conPropias: Cursada = { ...vacia(), umbrales: { promocion: 6, regular: 4 } };
    const r = usar(conPropias, a.s, materia, regla)!;
    assert.deepEqual(r.criterio, a.compartido.criterio, materia);
    const con5 = (x: Cursada) => niveles(notas(x, { Parcial: 5 }), regla, materia);
    assert.ok(!con5(c).includes('cumple'));
    assert.deepEqual(con5(r), con5(c), materia);
  }
});

test('G10f: un recuperatorio que ya tenías no ocupa el lugar de una evaluación del enlace', () => {
  const mia: Cursada = { ...vacia(), evaluaciones: [ev('o', 'P2 original', { nota: 3 }), ev('r', 'Parcial 2', { tipo: 'recuperatorio', reemplazaA: 'o', nota: 9 })] };
  const enviada: Cursada = { ...vacia(), evaluaciones: [ev('x', 'Primer parcial'), ev('y', 'Parcial 2')] };
  const r = usar(mia, armado(enviada).s)!;
  const nuevos = r.evaluaciones!.filter(e => e.nombre === 'Parcial 2');
  assert.deepEqual(nuevos.map(e => [e.tipo, e.nota, e.reemplazaA]).sort(), [['parcial', null, undefined], ['recuperatorio', 9, 'o']]);
});

test('G10g: un nombre que solo tiene caracteres invisibles se rechaza', () => {
  for (const invisible of ['\u200b', '\u200e', '\u200f', '\u061c', '\u2060', ' \u200b\u2060 ', '\u3164', '\u2800']) {
    assert.equal(L.leerEnlace(de([1, 'a', ID, [], [[invisible]], 0, 0, 0])).ok, false, JSON.stringify(invisible));
    assert.equal(L.leerEnlace(de([1, invisible, ID, [], [['a']], 0, 0, 0])).ok, false, JSON.stringify(invisible));
  }
  assert.equal(L.leerEnlace(de([1, 'a', ID, [], [['👩\u200d🔬 Lab']], 0, 0, 0])).ok, true);
});

// ---------- La garantía general ----------

const todasLasReglas: ReglaCursada[] = ['isi-2026', 'isi-2008-2026', 'electronica-2026']
  .flatMap(a => JSON.parse(readFileSync(`datos/reglas/utn-frvm-${a}.json`, 'utf8')).reglas);

type Azar = ReturnType<typeof azar>;
const elegirDe = <T>(z: Azar, xs: T[]) => xs[z.entre(0, xs.length - 1)]!;

/** Quien comparte: una cursada cualquiera, a veces con la regla o la estructura de su cátedra. */
function quienComparte(z: Azar, semilla: number): { c: Cursada; materiaId: string; regla?: ReglaCursada } {
  const estrictas = todasLasReglas.filter(r => r.promocion?.estricto);
  const regla = z.si(0.55) ? elegirDe(z, z.si(0.2) ? estrictas : todasLasReglas) : undefined;
  const materiaId = regla?.materiaId ?? elegirDe(z, ['fisica-1', 'ingles-1', 'analisis-matematico-1', 'economia']);
  let c = alAzar(semilla);
  if (regla && (regla.tipo === 'partes' || regla.tipo === 'puntos') && z.si(0.75)) {
    let d = A.agregarCursada(usuario([]), ID, { ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando' });
    d = A.usarEstructuraDeRegla(d, ID, '2026-1C', regla, nuevoId);
    const de = d.materias[0]!.cursadas[0]!;
    const evaluaciones = regla.tipo === 'puntos'
      ? [30, 30, 40].map((peso, k): Evaluacion => ({ id: `p${k}`, nombre: `Nota ${k + 1}`, tipo: 'otra', nota: null, parte: 'puntos', peso, ...(k === 2 && z.si(0.3) ? { minimo: z.entre(4, 8) } : {}) }))
      : (de.evaluaciones ?? []).map((e, k) => ({ ...e, nombre: `Nota ${k + 1}` }));
    c = { ...de, evaluaciones, ...(z.si(0.3) ? { criterio: c.criterio } : {}) };
  } else if (regla?.tipo === 'notas' && z.si(0.6)) {
    delete c.criterio;
    if (!c.estructura && z.si(0.5)) c.evaluaciones = c.evaluaciones!.map(({ minimo, frena, ...e }) => (e.conceptual && frena ? { ...e, frena } : z.si(0.25) && !e.conceptual && !e.opcional ? { ...e, minimo: minimo ?? z.entre(4, 8), ...(frena ? { frena } : {}) } : e));
  }
  if (!c.estructura && c.criterio && z.si(0.6)) c.criterio = { ...c.criterio, instancias: z.entre(2, 3) };
  if (z.si(0.25) && !c.estructura) {
    const cuantas = regla?.tipo === 'notas' && regla.instancias ? Math.min(regla.instancias, 5) : z.entre(2, 3);
    c.evaluaciones = Array.from({ length: cuantas }, (_, k): Evaluacion => ({ id: `n${k}`, nombre: `Nota ${k + 1}`, tipo: 'parcial', nota: null, ...(z.si(0.2) ? { minimo: z.entre(4, 7) } : {}) }));
    if (c.criterio) c.criterio = { ...c.criterio, instancias: cuantas };
  }
  if (z.si(0.2)) c.umbrales = { promocion: z.entre(6, 9), regular: z.entre(4, 6) };
  // Lo que queda afuera: sin parte y recuperatorios
  if (c.estructura && z.si(0.25)) c.evaluaciones = [...c.evaluaciones!, { id: 'suelta', nombre: 'Suelta', tipo: 'otra', nota: null, ...(z.si(0.3) ? { conceptual: true as const } : z.si(0.3) ? { minimo: 6 } : z.si(0.4) ? { opcional: true as const } : {}) }];
  if (z.si(0.15) && c.evaluaciones?.length) {
    const otra = c.evaluaciones[0]!;
    c.evaluaciones = [...c.evaluaciones, { id: 'recu', nombre: 'Recu', tipo: 'recuperatorio', nota: null, ...(otra.parte ? { parte: otra.parte } : {}), ...(z.si(0.5) && !otra.conceptual ? { reemplazaA: otra.id } : {}) }];
  }
  return { c, materiaId, ...(regla ? { regla } : {}) };
}

/** Quien recibe: sin nada, o con notas suyas que coinciden o no, mínimos, conceptuales, fechas y recuperatorios. */
function quienRecibe(z: Azar, nombres: string[]): Cursada {
  if (z.si(0.4)) return vacia();
  const propias: Evaluacion[] = Array.from({ length: z.entre(1, 4) }, (_, i) => {
    const e: Evaluacion = { id: `m${i}`, nombre: z.si(0.5) && nombres.length ? elegirDe(z, nombres) : `Mía ${i + 1}`, tipo: 'parcial', nota: null };
    if (z.si(0.2)) return { ...e, conceptual: true, ...(z.si(0.7) ? { resultado: z.si(0.5) ? 'aprobado' as const : 'desaprobado' as const } : {}), ...(z.si(0.3) ? { frena: 'promocion' as const } : {}) };
    if (z.si(0.2)) e.opcional = true;
    else if (z.si(0.2)) e.minimo = z.entre(4, 9);
    if (z.si(0.75)) e.nota = z.si(0.5) ? 10 : z.entre(2, 10);
    else e.fecha = '2026-09-01';
    return e;
  });
  const primera = propias[0]!;
  if (z.si(0.2) && !primera.conceptual) propias.push({ id: 'mr', nombre: z.si(0.7) && nombres.length ? elegirDe(z, nombres) : 'Mi recu', tipo: 'recuperatorio', reemplazaA: primera.id, nota: z.entre(6, 10) });
  return { ...vacia(), evaluaciones: propias };
}

test('garantía: con las mismas notas, quien recibe nunca ve «cumplís» donde quien comparte no', t => {
  const cuenta = { listas: 0, armados: 0, sinEnlace: 0, sinUsar: 0, sinGuardar: 0, comparados: 0, iguales: 0, veredictos: 0 };
  for (let semilla = 1; semilla <= 3000; semilla++) {
    const z = azar(semilla * 7919 + 13);
    const emisor = quienComparte(z, semilla);
    const enlace = L.armarEnlace(emisor.c, 'Materia', emisor.materiaId, emisor.regla);
    if (!enlace.ok) { cuenta.sinEnlace++; continue; }
    cuenta.armados++;
    if (!enlace.compartido.partes.length) cuenta.listas++;
    const van = new Set(enlace.compartido.evaluaciones.map(e => e.nombre));
    const misma = z.si(0.6);
    const materiaId = misma ? emisor.materiaId : elegirDe(z, ['fisica-1', 'ingles-1', 'arquitectura-computadoras', 'algoritmos-estructuras-datos', 'algebra-geometria-analitica', 'economia']);
    const regla = z.si(0.7) ? todasLasReglas.find(r => r.materiaId === materiaId && (!misma || r === emisor.regla || !emisor.regla)) : undefined;
    const reglaAca = misma && regla ? (emisor.regla ?? regla) : regla;
    // Una de cada cuatro ya tenía sus notas de referencia, más bajas
    const mia: Cursada = { ...quienRecibe(z, [...van]), ...(semilla % 4 ? {} : { umbrales: { promocion: 6, regular: 4 } }) };
    const x = leido(enlace.s);
    const partida = L.partidaDeEnlace(x, materiaId === x.materiaId ? reglaAca : undefined, materiaId);
    const inicial = E.borradorDe(mia);
    if (E.motivoEnlace(inicial, mia, partida)) { cuenta.sinUsar++; continue; }
    const armadoAca = E.armar(E.aplicarPartida(inicial, mia, partida, nuevoId), mia, reglaAca, nuevoId, materiaId);
    if (!armadoAca.ok) { cuenta.sinGuardar++; t.diagnostic(`sin guardar ${semilla}: ${armadoAca.error} ${JSON.stringify({ x, mia })}`); continue; }
    const recibida = armadoAca.previa;
    const propias = new Set((mia.evaluaciones ?? []).map(e => e.id));
    // Con notas de referencia propias van las del enlace, que pueden ser más exigentes (8,01), nunca menos
    const nuevaVacia = !mia.evaluaciones?.length && !mia.umbrales;
    cuenta.comparados++;
    if (nuevaVacia && materiaId === emisor.materiaId && reglaAca === emisor.regla) cuenta.iguales++;
    for (let carga = 0; carga < 10; carga++) {
      // De la 6 en adelante, la misma nota en todo: los bordes (8 justo, 7,5…)
      const pareja = carga < 6 ? null : [10, 7.5, 8, 9][carga - 6]!;
      // Las del enlace, con las mismas notas de los dos lados (también las que quien recibe ya tenía)
      const cargaTodo = carga === 0 ? 1 : carga === 1 ? 0.85 : carga < 6 ? 0.5 : carga === 6 ? 0.7 : 1;
      const valores = new Map([...van].map(nombre => [nombre, z.r() < cargaTodo
        ? { nota: pareja ?? (carga === 0 ? z.entre(7, 10) : carga === 1 ? elegirDe(z, [7.5, 8, 8, 10, 6]) : z.entre(3, 10)), resultado: pareja !== null || z.si(0.85) ? 'aprobado' as const : 'desaprobado' as const }
        : null]));
      // Las que quien recibe ya tenía cargadas valen lo mismo para los dos
      const compartida = (e: Evaluacion) => van.has(e.nombre) && e.tipo !== 'recuperatorio';
      const suya = new Map<string, Evaluacion>();
      const conCarga = (e: Evaluacion): Evaluacion => {
        const v = valores.get(e.nombre);
        if (!compartida(e) || suya.has(e.nombre)) return e;
        const nueva = !v ? e : e.conceptual ? { ...e, resultado: e.resultado ?? v.resultado } : { ...e, nota: e.nota ?? v.nota };
        suya.set(e.nombre, nueva);
        return nueva;
      };
      const alla: Cursada = { ...recibida, evaluaciones: recibida.evaluaciones!.map(conCarga) };
      const aca: Cursada = {
        ...emisor.c,
        evaluaciones: emisor.c.evaluaciones!.map(e => {
          const s = van.has(e.nombre) ? suya.get(e.nombre) : undefined;
          return s ? (e.conceptual ? { ...e, ...(s.resultado ? { resultado: s.resultado } : {}) } : { ...e, nota: s.nota }) : e;
        }),
      };
      // Un recuperatorio que ya tenía sobre una del enlace también lo tendría quien comparte
      for (const e of alla.evaluaciones!) {
        const original = e.tipo === 'recuperatorio' ? alla.evaluaciones!.find(o => o.id === e.reemplazaA) : undefined;
        if (!original || !compartida(original) || suya.get(original.nombre) !== original) continue;
        const suyaAlla = aca.evaluaciones!.find(o => o.nombre === original.nombre)!;
        aca.evaluaciones = [...aca.evaluaciones!, { ...e, id: `recu-${e.id}`, reemplazaA: suyaAlla.id, ...(suyaAlla.parte ? { parte: suyaAlla.parte } : {}) }];
      }
      const de = resumenCursada(aca, emisor.regla, emisor.materiaId);
      const r = resumenCursada(alla, reglaAca, materiaId);
      const donde = `semilla ${semilla}, carga ${carga}\n${JSON.stringify({ emisor, enlace: x, mia, materiaId, alla }, null, 0)}`;
      const pendienteCompartida = alla.evaluaciones!.some(e => compartida(e) && !e.opcional && (e.conceptual ? !e.resultado : e.nota === null));
      // En una lista, lo que ya tenía con nota cuenta: ahí la promesa vale mientras falte algo del enlace
      const cuentanLasSuyas = !alla.estructura && alla.evaluaciones!.some(e => propias.has(e.id) && !compartida(e) && !e.conceptual && e.nota !== null);
      const sinReglasCompartidas = !x.criterio && !x.soloRegla;
      for (const nivel of ['promocion', 'regular'] as const) {
        cuenta.veredictos++;
        const suyo = de.veredicto?.[nivel]?.estado;
        if (r.veredicto?.[nivel]?.estado !== 'cumple' || sinReglasCompartidas) continue;
        if (!cuentanLasSuyas || pendienteCompartida) assert.equal(suyo, 'cumple', `${nivel}: ${donde}`);
      }
      // Con partes, una conceptual que ya tenía desaprobada y el enlace no nombra sigue frenando
      const frenan = alla.estructura ? (mia.evaluaciones ?? []).filter(e => !van.has(e.nombre) && e.resultado === 'desaprobado') : [];
      for (const e of frenan) {
        for (const nivel of e.frena ? ['promocion'] as const : ['promocion', 'regular'] as const) assert.notEqual(r.veredicto?.[nivel]?.estado, 'cumple', `${nivel}, frena «${e.nombre}»: ${donde}`);
      }
      const mismaRegla = materiaId === emisor.materiaId && reglaAca === emisor.regla;
      if (nuevaVacia && mismaRegla) {
          for (const nivel of ['promocion', 'regular'] as const) assert.equal(r.veredicto?.[nivel]?.estado, de.veredicto?.[nivel]?.estado, `${nivel}: ${donde}`);
        assert.equal(r.total === null ? null : Math.round(r.total * 1e6), de.total === null ? null : Math.round(de.total * 1e6), `total: ${donde}`);
      }
    }
  }
  t.diagnostic(JSON.stringify(cuenta));
  assert.equal(cuenta.sinGuardar, 0, 'lo que se puede usar siempre se puede guardar');
  assert.ok(cuenta.comparados > 1000 && cuenta.iguales > 200 && cuenta.listas > 500 && cuenta.veredictos > 20_000, JSON.stringify(cuenta));
});
