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
  const b = E.aplicarPartida(E.borradorDe(c), c, L.partidaDeEnlace(leido(s), regla), nuevoId);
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
  let s = semilla;
  const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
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
      { id: 'PRIV-e4', nombre: 'PRIV-recu-suelto', tipo: 'recuperatorio', nota: null, parte: 'PRIV-parte' },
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

const bueno = [1, 'Álgebra', ID, [], [['Parcial 1'], ['Parcial 2']], 0, [8, 0, 6, 0]];
const con = (i: number, v: unknown) => bueno.map((x, k) => (k === i ? v : x));

test('hostil: un enlace roto o inventado se rechaza entero, sin excepciones', () => {
  assert.equal(L.leerEnlace(de(bueno)).ok, true);
  const s = armado(conGenerico()).s;
  const malos: Record<string, string> = {
    vacío: '', 'no es base64': '¡hola!', 'con relleno': `${de(bueno)}==`, truncado: s.slice(0, -7), 'un solo carácter': 'a',
    'no es JSON': b64('hola'), 'UTF-8 inválido': b64(new Uint8Array([0x5b, 0x22, 0xff, 0xfe, 0x22, 0x5d])),
    objeto: de({ v: 1 }), número: de(1), nulo: de(null), 'versión rara': de(con(0, '2')), 'versión 0': de(con(0, 0)), 'falta un campo': de(bueno.slice(0, 6)), 'sobra un campo': de([...bueno, 1]),
    'nombre no texto': de(con(1, 5)), 'nombre vacío': de(con(1, '  ')), 'nombre larguísimo': de(con(1, 'x'.repeat(81))), 'materia rara': de(con(2, '../x')), 'materia con mayúsculas': de(con(2, '__proto__')),
    'partes no lista': de(con(3, {})), 'evaluaciones no lista': de(con(4, 'x')), 'sin nada': de(con(4, [])),
    'evaluación objeto': de(con(4, [{ nombre: 'x' }])), '__proto__': b64(`[1,"a","${ID}",[],[{"__proto__":{"nombre":"x"}}],0,0]`),
    'nombre de evaluación no texto': de(con(4, [[1]])), 'nombre con control': de(con(4, [['a\u0000b']])), 'nombre que da vuelta el texto': de(con(4, [['a\u202eb']])), 'medio carácter': b64(`[1,"a","${ID}",[],[["\\ud800"]],0,0]`),
    'tipo recuperatorio': de(con(4, [['a', 3]])), 'parte sin partes': de(con(4, [['a', 0, 0]])), 'porcentaje sin partes': de(con(4, [['a', 0, -1, 50]])),
    'número enorme': b64(`[1,"a","${ID}",[["P",1e999]],[["a",0,0]],0,0]`), 'peso texto': de(con(3, [['P', '1']])), 'peso negativo': de([1, 'a', ID, [['P', -1]], [['a', 0, 0]], 0, 0]),
    'NaN': b64(`[1,"a","${ID}",[],[["a",0,-1,0,0,NaN]],0,0]`), 'flags raros': de(con(4, [['a', 0, -1, 0, 8]])), 'mínimo 11': de(con(4, [['a', 0, -1, 0, 0, 11]])),
    'opcional con mínimo': de(con(4, [['a'], ['b', 0, -1, 0, 2, 6]])), 'parte inexistente': de([1, 'a', ID, [['P', 1]], [['a', 0, 1]], 0, 0]), 'sin parte': de([1, 'a', ID, [['P', 1]], [['a']], 0, 0]),
    'no suman 100': de([1, 'a', ID, [['P', 1]], [['a', 0, 0, 30], ['b', 0, 0, 30]], 0, 0]), 'mejores con porcentajes': de([1, 'a', ID, [['P', 1, 1]], [['a', 0, 0, 50], ['b', 0, 0, 50]], 0, 0]),
    'mejores 61': de([1, 'a', ID, [['P', 1, 61]], [['a', 0, 0]], 0, 0]), 'puntos acompañados': de([1, 'a', ID, [['P', 1, 0, -1], ['Q', 1]], [['a', 0, 0], ['b', 0, 1]], 0, 0]),
    'mínimo por parte sin partes': de(con(5, 6)), 'mínimo por parte 12': de([1, 'a', ID, [['P', 1]], [['a', 0, 0]], 12, 0]),
    'regular pide más': de(con(6, [6, 0, 8, 0])), 'criterio sin regular': de(con(6, [8, 0, 0, 0])), 'criterio 20': de(con(6, [20, 0, 6, 0])), 'instancias 61': de(con(6, [8, 0, 6, 0, 61])), 'criterio texto': de(con(6, ['8', 0, 6, 0])),
    '13 partes': de([1, 'a', ID, Array.from({ length: 13 }, (_, i) => [`P${i}`, 1]), [['a', 0, 0]], 0, 0]),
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

test('recibir con partes: lo que ya tenías y el enlace no nombra no frena nada, y conserva su nota o resultado', () => {
  const mio: Cursada = {
    ...vacia(),
    evaluaciones: [
      { id: 'a', nombre: 'Coloquio', tipo: 'otra', nota: null, conceptual: true, resultado: 'desaprobado' },
      { id: 'b', nombre: 'Informe', tipo: 'tp', nota: 2, minimo: 6, frena: 'promocion' },
    ],
  };
  const enviada: Cursada = { ...vacia(), evaluaciones: [{ id: 'x', nombre: 'Parcial 1', tipo: 'parcial', nota: null, parte: 'q' }], estructura: { partes: [{ id: 'q', nombre: 'Teoría', peso: 1 }] } };
  const conNota = (c: Cursada): Cursada => ({ ...c, evaluaciones: c.evaluaciones!.map(e => (e.nombre === 'Parcial 1' ? { ...e, nota: 9 } : e)) });
  const r = recibir(mio, armado(enviada).s);
  const dice = (c: Cursada) => { const v = resumenCursada(conNota(c), undefined, ID).veredicto!; return [v.promocion!.estado, v.regular!.estado]; };
  assert.deepEqual(dice(r), dice(recibir(vacia(), armado(enviada).s)));
  assert.equal(r.evaluaciones!.find(e => e.nombre === 'Coloquio')!.resultado, 'desaprobado');
  assert.equal(r.evaluaciones!.find(e => e.nombre === 'Informe')!.nota, 2);
});

test('ida y vuelta: con notas de referencia propias y sin decir cómo se aprueba, el veredicto es el mismo', () => {
  const evaluaciones: Evaluacion[] = [{ id: 'a', nombre: 'P1', tipo: 'parcial', nota: null, parte: 'p' }, { id: 'b', nombre: 'P2', tipo: 'parcial', nota: null, parte: 'p' }];
  const c: Cursada = { ...vacia(), umbrales: { promocion: 9, regular: 7 }, estructura: { partes: [{ id: 'p', nombre: 'Todo', peso: 1 }] }, evaluaciones };
  const otra = recibir(vacia(), armado(c).s);
  for (const nota of [6, 7, 8.5, 9]) {
    const con = (x: Cursada) => resumenCursada({ ...x, evaluaciones: x.evaluaciones!.map(e => ({ ...e, nota })) }, undefined, ID).veredicto;
    assert.deepEqual([con(otra)?.promocion?.estado, con(otra)?.regular?.estado], [con(c)?.promocion?.estado, con(c)?.regular?.estado], `con ${nota}`);
  }
});

test('recibir con cambios sin guardar: parte de lo guardado, y «Deshacer» vuelve a esos cambios', () => {
  const c = conGenerico(0);
  const sinGuardar = E.agregarItem(E.borradorDe(c), E.borradorDe(c).partes[0]!.id, () => 'nueva');
  const r = E.recibirEnlace(c, L.partidaDeEnlace(leido(armado(conGenerico(1)).s)), sinGuardar, nuevoId);
  assert.equal(r.previo, sinGuardar);
  assert.equal(r.habiaCambios, true);
  assert.ok(!r.nuevo.items.some(x => x.e.id === 'nueva'), 'lo que no se guardó no se mezcla');
  assert.equal(E.recibirEnlace(c, L.partidaDeEnlace(leido(armado(conGenerico(1)).s)), null, nuevoId).habiaCambios, false);
});
