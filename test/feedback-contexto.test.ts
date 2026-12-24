import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTEXTO_MAX, DATOS_AVISO, MOTIVOS, MOTIVOS_POR_DATO, armarEnvio, camposDelEnvio, contextoDesde, mandarEnvio, textoParaCompartir, validarMensaje,
} from '../src/vista/feedback.ts';
import { armarContexto, notasQueMuestra, retomarBorrador, valorActual } from '../src/vista/feedback-contexto.ts';
import type { Cursada, Plan, ReglaCursada } from '../src/motor/tipos.ts';

const plan = {
  carrera: { id: 'isi', nombre: 'Ingeniería en Sistemas' }, anioPlan: 2023,
  materias: [
    { id: 'am1', nombre: 'Análisis I', regimen: 'anual', correlativas: { cursar: { regularizadas: [], aprobadas: [] }, rendir: { aprobadas: [] } } },
    { id: 'am2', nombre: 'Análisis II', regimen: '2C', verificar: ['duda uno', 'duda dos'], correlativas: { cursar: { regularizadas: ['am1'], aprobadas: ['alg'] }, rendir: { aprobadas: 'todas' } } },
    { id: 'alg', nombre: 'Álgebra', regimen: null, correlativas: { cursar: { regularizadas: [], aprobadas: [] }, rendir: { aprobadas: [] } } },
  ],
  electivas: [{ id: 'e1', nombre: 'Electiva 1', regimen: '1C', horas: null }],
  requisitos: [{ id: 'pps', nombre: 'PPS', verificar: ['sin horas'] }],
  paquetesElectivas: [{ id: 'p4', nombre: '4.º año', horasExigidas: 6 }, { id: 'p5', nombre: '5.º año', horasExigidas: null }],
  titulos: [{ id: 't1', nombre: 'Analista' }, { id: 't2', nombre: 'Ingeniería' }],
} as unknown as Plan;

test('cada tipo de dato tiene motivos de la lista cerrada y termina en «Otra cosa»', () => {
  for (const d of DATOS_AVISO) {
    const motivos = MOTIVOS_POR_DATO[d];
    assert.ok(motivos.every(k => MOTIVOS[k]), d);
    assert.equal(motivos.at(-1), 'otra', d);
  }
});

test('con motivo elegido el mensaje es opcional, pero no puede pasar del máximo', () => {
  assert.equal(validarMensaje('', 'otro-cuatrimestre'), null);
  assert.ok(validarMensaje('', 'otra'), '«Otra cosa» sola no dice qué está mal');
  assert.equal(validarMensaje('  corto ', 'otro-cuatrimestre'), null);
  assert.ok(validarMensaje('a'.repeat(2001), 'otra'));
  assert.ok(validarMensaje(''));
});

test('contextoDesde conserva el tipo de dato que trae el botón', () => {
  assert.deepEqual(contextoDesde({ desde: 'regla', titulo: 'X', dato: 'notas' }, () => undefined), { desde: 'regla', titulo: 'X', dato: 'notas' });
});

test('lo que Regu muestra hoy sale del plan, según el tipo de dato', () => {
  assert.equal(valorActual('correlativas', plan, 'am2'), 'Regular: Análisis I. Aprobada: Álgebra. Rendir: todas');
  assert.equal(valorActual('correlativas', plan, 'am1'), 'Regular: ninguna. Aprobada: ninguna. Rendir: ninguna');
  assert.equal(valorActual('cuatrimestre', plan, 'am2'), '2.º cuatrimestre');
  assert.equal(valorActual('cuatrimestre', plan, 'alg'), 'Régimen sin confirmar');
  assert.equal(valorActual('electivas', plan, 'e1'), 'Horas: sin especificar');
  assert.equal(valorActual('electivas', plan, undefined), '4.º año: 6 h · 5.º año: horas sin especificar');
  assert.equal(valorActual('titulo', plan, undefined), 'Analista · Ingeniería');
  assert.equal(valorActual('notas', plan, 'am1', 'Promocionar 8'), 'Promocionar 8');
  assert.equal(valorActual('horario', plan, 'am1'), undefined);
  assert.equal(valorActual(undefined, plan, 'am2'), 'duda uno · duda dos');
  assert.equal(valorActual('otro', plan, 'pps'), 'sin horas');
  assert.equal(valorActual('correlativas', plan, 'no-existe'), undefined);
});

test('las notas que muestra: las de Regu, nunca las que fijó la persona', () => {
  const cursada = { id: 'c', ciclo: 2026, evaluaciones: [] } as unknown as Cursada;
  assert.equal(notasQueMuestra(cursada, undefined), 'Promocionar 8 · Regularizar 6 (regla general)');
  assert.equal(notasQueMuestra({ ...cursada, umbrales: { promocion: 9.5, regular: 5.5 } }, undefined), 'Cada parte: 6 (valor por defecto)');
  const regla = { resumen: 'Se aprueba así', tipo: 'texto', verificar: [] } as unknown as ReglaCursada;
  assert.equal(notasQueMuestra({ ...cursada, umbrales: { promocion: 9.5, regular: 5.5 } }, regla), 'Se aprueba así');
  assert.equal(notasQueMuestra(undefined, undefined), undefined);
});

test('el contexto completo: carrera, plan, materia, dato, motivo y valor, recortado', () => {
  const aviso = { desde: 'regla' as const, titulo: 'Datos sin confirmar', materiaId: 'am2' };
  assert.deepEqual(armarContexto(plan, aviso, { dato: 'cuatrimestre', motivo: 'otro-cuatrimestre' }), {
    desde: 'regla', titulo: 'Datos sin confirmar', materia: 'Análisis II', dato: 'cuatrimestre',
    carrera: 'Ingeniería en Sistemas', plan: '2023', actual: '2.º cuatrimestre', motivo: 'otro-cuatrimestre',
  });
  // un motivo de otro tipo de dato no viaja
  assert.equal(armarContexto(plan, aviso, { dato: 'titulo', motivo: 'otro-cuatrimestre' }).motivo, undefined);
  // el tipo que trae el botón manda sobre el elegido a mano
  assert.equal(armarContexto(plan, { ...aviso, dato: 'notas' }, { dato: 'titulo' }).dato, 'notas');
  assert.equal(armarContexto(plan, { ...aviso, materiaId: 'pps' }, {}).materia, 'PPS');
  const largo = armarContexto(plan, { desde: 'regla', titulo: 'X' }, { dato: 'notas' }, 'n'.repeat(500));
  assert.equal(largo.actual!.length, CONTEXTO_MAX);
});

const guardado = {
  tipo: 'idea' as const, mensaje: 'lo que ya escribí', incluirTecnico: false,
  aviso: { desde: 'regla' as const, titulo: 'A', materiaId: 'am1' }, dato: 'cuatrimestre' as const, motivo: 'otra' as const,
};

test('retomar el borrador: sin botón queda como estaba y sin borrador arranca de cero', () => {
  assert.equal(retomarBorrador(guardado, undefined), guardado);
  assert.deepEqual(retomarBorrador(null, undefined), { tipo: 'otro', mensaje: '', incluirTecnico: true });
  assert.deepEqual(retomarBorrador(null, guardado.aviso), { tipo: 'regla', mensaje: '', incluirTecnico: true, aviso: guardado.aviso });
});

test('retomar desde el mismo botón conserva el motivo; desde otro, gana el nuevo y no se pierde el texto', () => {
  assert.equal(retomarBorrador(guardado, { ...guardado.aviso }), guardado);
  const nuevo = { desde: 'regla' as const, titulo: 'A', materiaId: 'am2' };
  assert.deepEqual(retomarBorrador(guardado, nuevo), { tipo: 'regla', mensaje: 'lo que ya escribí', incluirTecnico: false, aviso: nuevo });
  // un borrador viejo (contexto con nombres, sin aviso) también cede ante el botón
  const viejo = { tipo: 'regla' as const, mensaje: 'texto', incluirTecnico: true, contexto: { desde: 'regla' as const, titulo: 'B' } };
  assert.deepEqual(retomarBorrador(viejo, nuevo), { tipo: 'regla', mensaje: 'texto', incluirTecnico: true, aviso: nuevo });
  assert.equal(retomarBorrador(viejo, undefined), viejo);
});

test('«Ver qué se manda» muestra el contexto aunque no vayan datos técnicos', () => {
  const e = armarEnvio({
    tipo: 'regla', mensaje: '', incluirTecnico: false, tecnico: { version: '9', pantalla: 'p', navegador: 'n', tema: 't' },
    contexto: armarContexto(plan, { desde: 'regla', titulo: 'T', materiaId: 'am2' }, { dato: 'cuatrimestre', motivo: 'otro-cuatrimestre' }),
  });
  assert.deepEqual(camposDelEnvio(e), [
    ['Carrera', 'Ingeniería en Sistemas'], ['Plan', '2023'], ['Sobre', 'T'], ['Materia', 'Análisis II'],
    ['Dato', 'Cuatrimestre'], ['Regu muestra', '2.º cuatrimestre'], ['Motivo', MOTIVOS['otro-cuatrimestre']],
  ]);
  const t = textoParaCompartir(e);
  assert.ok(t.includes('Motivo: ') && !t.includes('Versión'), t);
});

test('el envío devuelve qué pasó, con o sin red', async () => {
  const e = armarEnvio({ tipo: 'idea', mensaje: 'una idea muy buena', incluirTecnico: false, tecnico: { version: '', pantalla: '', navegador: '', tema: '' } });
  const cuerpos: string[] = [];
  const con = (status: number) => (async (_u: unknown, i?: RequestInit) => { cuerpos.push(String(i?.body)); return new Response(null, { status }); }) as typeof fetch;
  assert.equal(await mandarEnvio('/x', e, con(201)), 'enviado');
  assert.equal(await mandarEnvio('/x', e, con(429)), 'tope');
  assert.equal(await mandarEnvio('/x', e, con(502)), 'servidor');
  assert.equal(await mandarEnvio('/x', e, (async () => { throw new Error('sin red'); }) as typeof fetch), 'red');
  assert.deepEqual(JSON.parse(cuerpos[0]!), e);
});
