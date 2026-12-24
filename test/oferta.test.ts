// Oferta de otras carreras (T4 y T6, S5 y S6): qué materias de ISI se dictan también en Electrónica, Mecánica, Química y Civil,
// en qué cuatrimestre y con qué horario. Los nombres entre comillas son los de cada plan 2023 (Electrónica, Mecánica y Química:
// imagen escaneada; Civil: texto del PDF); los horarios, los de la grilla del 2C 2026 (basicas.xlsx).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validar, validarOferta } from '../src/datos/validar.ts';
import { cargarOferta, type ArchivoOferta } from '../src/datos/oferta.ts';
import { plan } from './ayuda.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUTA = join(raiz, 'datos/oferta/utn-frvm-2026.json');
const leer = (): ArchivoOferta => JSON.parse(readFileSync(RUTA, 'utf8'));
const sinTildes = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Nombre de la materia en el plan de Electrónica 2023 y régimen que figura ahí.
const ELECTRONICA: Record<string, { nombre: string; cuatrimestre: '1C' | '2C' | 'anual' }> = {
  'algebra-geometria-analitica': { nombre: 'Álgebra y Geometría Analítica', cuatrimestre: '1C' },
  'analisis-matematico-1': { nombre: 'Análisis Matemático I', cuatrimestre: '1C' },
  'ingenieria-sociedad': { nombre: 'Ingeniería y Sociedad', cuatrimestre: '1C' },
  'analisis-matematico-2': { nombre: 'Análisis Matemático II', cuatrimestre: '2C' },
  'fisica-1': { nombre: 'Física I', cuatrimestre: '2C' },
  'fisica-2': { nombre: 'Física II', cuatrimestre: '1C' },
  'probabilidad-estadistica': { nombre: 'Probabilidad y Estadística', cuatrimestre: '1C' },
  'ingles-1': { nombre: 'Ingles I', cuatrimestre: 'anual' },
  'ingles-2': { nombre: 'Ingles II', cuatrimestre: 'anual' },
  'legislacion': { nombre: 'Legislación', cuatrimestre: '1C' },
  'economia': { nombre: 'Economía', cuatrimestre: '1C' },
};

type Esperado = Record<string, { nombre: string; cuatrimestre: '1C' | '2C' | 'anual' }>;

// Plan de Ingeniería Mecánica 2023 (imagen), columna «Régimen», tal como se lee:
// «1 Análisis Matemático I 1C», «3 Algebra y Geometría Analítica 1C» (sin tilde), «4 Física I 2C», «5 Ingeniería y Sociedad A»,
// «12 Análisis Matemático II 1C», «13 Física II A», «16 Inglés I A», «24 Probabilidad y Estadística A», «25 Ingles II A» (sin tilde).
// «26 Economía» y «38 Legislación» tienen el régimen vacío (todo el 4.º y el 5.º nivel): quedan afuera. «22 Calculo Avanzado» no es Análisis Numérico.
const MECANICA: Esperado = {
  'analisis-matematico-1': { nombre: 'Análisis Matemático I', cuatrimestre: '1C' },
  'algebra-geometria-analitica': { nombre: 'Algebra y Geometría Analítica', cuatrimestre: '1C' },
  'fisica-1': { nombre: 'Física I', cuatrimestre: '2C' },
  'ingenieria-sociedad': { nombre: 'Ingeniería y Sociedad', cuatrimestre: 'anual' },
  'analisis-matematico-2': { nombre: 'Análisis Matemático II', cuatrimestre: '1C' },
  'fisica-2': { nombre: 'Física II', cuatrimestre: 'anual' },
  'ingles-1': { nombre: 'Inglés I', cuatrimestre: 'anual' },
  'probabilidad-estadistica': { nombre: 'Probabilidad y Estadística', cuatrimestre: 'anual' },
  'ingles-2': { nombre: 'Ingles II', cuatrimestre: 'anual' },
};

// Plan de Ingeniería Química 2023 (imagen): «2 Ingeniería y Sociedad 2C», «3 Álgebra y Geometría Analítica 1C»,
// «4 Análisis Matemático I 1C», «5 Física I 2C», «16 Inglés I A», «10 Probabilidad y Estadística 1C», «12 Análisis Matemático II 1C»,
// «13 Física II 2C», «26 Inglés II A», «15 Legislación 1C», «30 Economía 1C». «19 Matemática Superior Aplicada» no es Análisis Numérico.
const QUIMICA: Esperado = {
  'ingenieria-sociedad': { nombre: 'Ingeniería y Sociedad', cuatrimestre: '2C' },
  'algebra-geometria-analitica': { nombre: 'Álgebra y Geometría Analítica', cuatrimestre: '1C' },
  'analisis-matematico-1': { nombre: 'Análisis Matemático I', cuatrimestre: '1C' },
  'fisica-1': { nombre: 'Física I', cuatrimestre: '2C' },
  'ingles-1': { nombre: 'Inglés I', cuatrimestre: 'anual' },
  'probabilidad-estadistica': { nombre: 'Probabilidad y Estadística', cuatrimestre: '1C' },
  'analisis-matematico-2': { nombre: 'Análisis Matemático II', cuatrimestre: '1C' },
  'fisica-2': { nombre: 'Física II', cuatrimestre: '2C' },
  'ingles-2': { nombre: 'Inglés II', cuatrimestre: 'anual' },
  'legislacion': { nombre: 'Legislación', cuatrimestre: '1C' },
  'economia': { nombre: 'Economía', cuatrimestre: '1C' },
};

// Plan de Ingeniería Civil 2023 (texto): el régimen solo está en el 1.er nivel: «1 Análisis Matemático I 1C»,
// «2 Álgebra y Geometría Analítica 1C», «3 Ingeniería y Sociedad 1C», «7 Física I 2C». AM II, Física II, «Probabilidad y Estadísticas»,
// Inglés I y II y Economía no tienen régimen: quedan afuera. «Ingeniería Legal» no es Legislación.
const CIVIL: Esperado = {
  'analisis-matematico-1': { nombre: 'Análisis Matemático I', cuatrimestre: '1C' },
  'algebra-geometria-analitica': { nombre: 'Álgebra y Geometría Analítica', cuatrimestre: '1C' },
  'ingenieria-sociedad': { nombre: 'Ingeniería y Sociedad', cuatrimestre: '1C' },
  'fisica-1': { nombre: 'Física I', cuatrimestre: '2C' },
};

const POR_CARRERA: Record<string, Esperado> = { electronica: ELECTRONICA, mecanica: MECANICA, quimica: QUIMICA, civil: CIVIL };
const TOTAL = Object.values(POR_CARRERA).reduce((n, e) => n + Object.keys(e).length, 0);
const deCarrera = (a: ArchivoOferta, carrera: string) => a.ofertas.filter(o => o.carrera === carrera);

test('la oferta 2026 es válida contra el plan ISI 2023 y el validador la reconoce', () => {
  const archivo = leer();
  assert.deepEqual(validarOferta(archivo, plan).errores, []);
  assert.equal(validar(archivo).tipo, 'oferta');
  assert.equal(archivo.planId, plan.id);
  assert.equal(archivo.ciclo, 2026);
  assert.deepEqual(archivo.carreras, [
    { id: 'electronica', nombre: 'Ingeniería Electrónica', planAnio: 2023 },
    { id: 'mecanica', nombre: 'Ingeniería Mecánica', planAnio: 2023 },
    { id: 'quimica', nombre: 'Ingeniería Química', planAnio: 2023 },
    { id: 'civil', nombre: 'Ingeniería Civil', planAnio: 2023 },
  ]);
});

test('cada oferta es una básica común: misma materia de ISI con el mismo nombre que en el plan de Electrónica', () => {
  const ofertas = deCarrera(leer(), 'electronica');
  assert.deepEqual(ofertas.map(o => o.materiaId).sort(), Object.keys(ELECTRONICA).sort());
  for (const o of ofertas) {
    const esperado = ELECTRONICA[o.materiaId]!;
    const isi = plan.materias.find(m => m.id === o.materiaId);
    assert.ok(isi, `${o.materiaId} no está en el plan ISI`);
    assert.equal(o.nombreEnCarrera, esperado.nombre);
    assert.equal(sinTildes(isi.nombre), sinTildes(esperado.nombre), `«${esperado.nombre}» no coincide con «${isi.nombre}»`);
  }
});

test('el cuatrimestre de Electrónica sale de su plan 2023 (Física I y AM II en el 2C; Física II en el 1C; Inglés anual)', () => {
  const ofertas = deCarrera(leer(), 'electronica');
  for (const o of ofertas) {
    assert.equal(o.cuatrimestre, ELECTRONICA[o.materiaId]!.cuatrimestre, o.materiaId);
    assert.equal(o.origen, 'plan', o.materiaId);
  }
  const por = (id: string) => ofertas.find(o => o.materiaId === id)!;
  assert.equal(por('fisica-1').cuatrimestre, '2C');
  assert.equal(por('analisis-matematico-2').cuatrimestre, '2C');
  assert.equal(por('fisica-2').cuatrimestre, '1C');
  assert.equal(por('probabilidad-estadistica').cuatrimestre, '1C');
  assert.equal(por('ingles-1').cuatrimestre, 'anual');
});

test('horarios: solo los de la grilla del 2C 2026 con día y hora seguros; el resto queda sin conocer', () => {
  const ofertas = deCarrera(leer(), 'electronica');
  const horarios = Object.fromEntries(ofertas.map(o => [o.materiaId, o.horarios]));
  assert.deepEqual(horarios['analisis-matematico-2'], [
    { dia: 'mie', inicio: '14:00', fin: '17:20' },
    { dia: 'vie', inicio: '14:00', fin: '17:20' },
  ]);
  assert.deepEqual(horarios['fisica-1'], [
    { dia: 'mar', inicio: '18:15', fin: '21:35' },
    { dia: 'jue', inicio: '18:15', fin: '21:35' },
  ]);
  for (const o of ofertas) {
    if (o.materiaId === 'analisis-matematico-2' || o.materiaId === 'fisica-1') continue;
    assert.equal(o.horarios, null, `${o.materiaId} no debería tener horario`);
  }
  // Nunca hay horario de un 1C ni de una anual, en ninguna carrera: la única grilla es la del 2C 2026.
  for (const o of leer().ofertas) if (o.cuatrimestre !== '2C') assert.equal(o.horarios, null, `${o.materiaId}/${o.carrera}`);
});

test('Mecánica, Química y Civil: solo las básicas comunes, con el nombre y el régimen de su plan 2023, una por materia', () => {
  const archivo = leer();
  for (const carrera of ['mecanica', 'quimica', 'civil']) {
    const esperado = POR_CARRERA[carrera]!;
    const ofertas = deCarrera(archivo, carrera);
    assert.deepEqual(ofertas.map(o => o.materiaId).sort(), Object.keys(esperado).sort(), carrera);
    for (const o of ofertas) {
      const e = esperado[o.materiaId]!;
      const isi = plan.materias.find(m => m.id === o.materiaId);
      assert.ok(isi, `${o.materiaId} no está en el plan ISI`);
      assert.equal(o.nombreEnCarrera, e.nombre, `${carrera}/${o.materiaId}`);
      assert.equal(sinTildes(isi.nombre), sinTildes(e.nombre), `«${e.nombre}» no coincide con «${isi.nombre}»`);
      assert.equal(o.cuatrimestre, e.cuatrimestre, `${carrera}/${o.materiaId}`);
      assert.equal(o.origen, 'plan', `${carrera}/${o.materiaId}`);
      assert.match(o.verificar.join(' '), /no oficial/i, `${carrera}/${o.materiaId}`);
    }
  }
  // Lo que no se adivina: sin régimen en el plan o con otro nombre, queda afuera
  const ids = (c: string) => deCarrera(archivo, c).map(o => o.materiaId);
  for (const id of ['economia', 'legislacion', 'analisis-numerico']) assert.equal(ids('mecanica').includes(id), false, `mecanica/${id}`);
  assert.equal(ids('quimica').includes('analisis-numerico'), false);
  for (const id of ['analisis-matematico-2', 'fisica-2', 'probabilidad-estadistica', 'ingles-1', 'ingles-2', 'economia', 'legislacion']) {
    assert.equal(ids('civil').includes(id), false, `civil/${id}`);
  }
  assert.equal(archivo.ofertas.some(o => /qu[ií]mica general/i.test(o.nombreEnCarrera)), false);
});

test('Mecánica, Química y Civil: horarios solo donde la grilla del 2C 2026 da día y hora que cierran', () => {
  const archivo = leer();
  const horarios = (carrera: string) => Object.fromEntries(deCarrera(archivo, carrera).map(o => [o.materiaId, o.horarios]));
  // Hoja «1º AÑO 2º CUAT», turno tarde, MECÁNICA: «FISICA I» en O24 (13:20)–O32 (16:40) y R24–R32, «(5 HS)»
  assert.deepEqual(horarios('mecanica'), {
    ...Object.fromEntries(Object.keys(MECANICA).map(id => [id, null])),
    'fisica-1': [{ dia: 'mar', inicio: '13:20', fin: '16:40' }, { dia: 'vie', inicio: '13:20', fin: '16:40' }],
  });
  // Química: «ING. Y SOC.» en J25 (15:10)–J32 (17:50), «(4 HS)»; hoja «2º AÑO 2º CUAT», «FISICA II» en O23 (13:30)–O34 (16:50) y R24 (14:40)–R35 (18:00), «(5 HS)».
  // Física I de Química queda sin conocer: lunes 12:30–16:00 dice «(4 HS)» y viernes 14:00–17:20 dice «(6 HS)»; no cierra.
  assert.deepEqual(horarios('quimica'), {
    ...Object.fromEntries(Object.keys(QUIMICA).map(id => [id, null])),
    'ingenieria-sociedad': [{ dia: 'mie', inicio: '15:10', fin: '17:50' }],
    'fisica-2': [{ dia: 'mar', inicio: '13:30', fin: '16:50' }, { dia: 'vie', inicio: '14:40', fin: '18:00' }],
  });
  // Civil: la Física I del turno mañana (martes y miércoles 8:00–11:20) tiene un profesor distinto cada día: no se sabe si es una comisión o dos
  assert.deepEqual(horarios('civil'), Object.fromEntries(Object.keys(CIVIL).map(id => [id, null])));
});

test('todo es «a confirmar»: cada oferta trae al menos una duda y el archivo dice que no es oficial', () => {
  const archivo = leer();
  assert.match(archivo.nota, /no oficial/i);
  for (const o of archivo.ofertas) assert.ok(Array.isArray(o.verificar) && o.verificar.length > 0, o.materiaId);
  const avisos = validarOferta(archivo, plan).avisos;
  assert.ok(avisos.some(a => /fisica-1.*verificar/.test(a)), avisos.join('\n'));
});

function roto(cambiar: (a: ArchivoOferta) => void): string[] {
  const a = leer();
  cambiar(a);
  return validarOferta(a, plan).errores;
}

test('el validador rechaza cada error de una oferta, uno por vez', () => {
  const casos: [string, (a: ArchivoOferta) => void, RegExp][] = [
    ['materia fuera del plan', a => { a.ofertas[0]!.materiaId = 'no-existe'; }, /oferta no-existe\/electronica: la materia no está en el plan/],
    ['carrera no declarada', a => { a.ofertas[0]!.carrera = 'industrial'; }, /: la carrera 'industrial' no está declarada en 'carreras'/],
    ['cuatrimestre inválido', a => { a.ofertas[0]!.cuatrimestre = '3C' as never; }, /: cuatrimestre '3C' inválido \(1C, 2C o anual\)/],
    ['origen inválido', a => { a.ofertas[0]!.origen = 'rumor' as never; }, /: origen 'rumor' inválido \(plan o grilla\)/],
    ['inicio igual al fin', a => { a.ofertas.find(o => o.horarios)!.horarios![0]!.fin = '14:00'; }, /: horarios\[0\]: La hora de fin tiene que ser después de la de inicio/],
    ['inicio después del fin', a => { a.ofertas.find(o => o.horarios)!.horarios![0]!.inicio = '18:00'; }, /: horarios\[0\]: La hora de fin tiene que ser después de la de inicio/],
    ['día inválido', a => { a.ofertas.find(o => o.horarios)!.horarios![1]!.dia = 'dom' as never; }, /: horarios\[1\]: Elegí un día de lunes a sábado/],
    ['hora mal escrita', a => { a.ofertas.find(o => o.horarios)!.horarios![0]!.inicio = '25:00'; }, /: horarios\[0\]: Escribí la hora como 18:30/],
    ['horarios que no son lista ni null', a => { (a.ofertas[0] as { horarios: unknown }).horarios = 'mañana'; }, /: 'horarios' debe ser una lista o null/],
    ['oferta repetida', a => { a.ofertas.push(structuredClone(a.ofertas[0]!)); }, /: repetida para la misma materia y carrera/],
    ['verificar que no es lista', a => { (a.ofertas[0] as { verificar: unknown }).verificar = 'dudas'; }, /: 'verificar' debe ser una lista/],
    ['carrera repetida', a => { a.carreras.push(structuredClone(a.carreras[0]!)); }, /carrera 'electronica': id duplicado/],
    ['plan equivocado', a => { a.planId = 'utn-frvm-isi-2008'; }, /oferta: planId 'utn-frvm-isi-2008' no es el plan 'utn-frvm-isi-2023'/],
    ['ciclo inválido', a => { a.ciclo = 'este' as never; }, /oferta: ciclo inválido/],
  ];
  for (const [nombre, cambiar, esperado] of casos) {
    const errores = roto(cambiar);
    assert.equal(errores.length, 1, `${nombre}: ${errores.join(' | ')}`);
    assert.match(errores[0]!, esperado, nombre);
  }
  assert.deepEqual(validarOferta({ tipo: 'oferta' }).errores.slice(0, 2), ["oferta: falta el campo 'schemaVersion'", "oferta: falta el campo 'id'"]);
  assert.deepEqual(validarOferta([]).errores, ['oferta: el archivo no es un objeto']);
});

test('cargarOferta: devuelve la oferta si es válida y los errores si no (la app no la usa rota)', () => {
  const ok = cargarOferta(leer(), plan);
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.oferta.ofertas.length, TOTAL);
  const mal = leer();
  mal.ofertas[0]!.materiaId = 'no-existe';
  const r = cargarOferta(mal, plan);
  assert.equal(r.ok, false);
  if (!r.ok) assert.deepEqual(r.errores, ['Oferta: oferta no-existe/electronica: la materia no está en el plan']);
  const sinPlan = cargarOferta(leer(), null);
  assert.deepEqual(sinPlan, { ok: false, errores: ['Oferta: no hay plan válido para comprobarla'] });
});

test('validar-datos no corta la salida cuando quien la lee va lento', async () => {
  // La salida supera los 64 KB que entran en la tubería: terminar con process.exit() perdía el resto
  const script = join(raiz, 'herramientas/validar-datos.mjs');
  const salida = await new Promise<string>((resolve, reject) => {
    const child = spawn(process.execPath, [script], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');

    child.stdout.on('data', (chunk: string) => {
      child.stdout.pause();
      setTimeout(() => {
        out += chunk;
        child.stdout.resume();
      }, 1000);
    });

    child.stderr.on('data', (chunk: string) => {
      err += chunk;
    });

    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) resolve(out);
      else reject(new Error(`validar-datos terminó con código ${code}: ${err}`));
    });
  });
  assert.ok(Buffer.byteLength(salida) > 65536, `llegaron ${Buffer.byteLength(salida)} bytes`);
  assert.match(salida, /✓ datos\/oferta\/utn-frvm-2026\.json: 0 errores/);
});

test('validar-datos revisa datos/oferta contra el plan y falla con una oferta rota', () => {
  const salida = execFileSync(process.execPath, [join(raiz, 'herramientas/validar-datos.mjs')], { encoding: 'utf8' });
  assert.match(salida, /✓ datos\/oferta\/utn-frvm-2026\.json: 0 errores/);
  const dir = mkdtempSync(join(tmpdir(), 'regu-oferta-'));
  try {
    const mal = leer();
    mal.ofertas[0]!.materiaId = 'no-existe';
    const archivo = join(dir, 'oferta.json');
    writeFileSync(archivo, JSON.stringify(mal));
    let codigo = 0;
    let out = '';
    try {
      execFileSync(process.execPath, [join(raiz, 'herramientas/validar-datos.mjs'), archivo], { encoding: 'utf8' });
    } catch (e) {
      const err = e as { status: number; stdout: string };
      codigo = err.status;
      out = err.stdout;
    }
    assert.equal(codigo, 1);
    assert.match(out, /ERROR {2}oferta no-existe\/electronica: la materia no está en el plan/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
