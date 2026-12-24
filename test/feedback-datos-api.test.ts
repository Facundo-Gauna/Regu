import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ETIQUETAS, LIMITES, armarIssue, manejar, validarEnvio, type Entorno } from '../api/feedback.ts';
import { DATOS_MAX_RESPUESTAS, mandarEnvio, type EnvioDatos } from '../src/vista/feedback.ts';

const ORIGEN = 'https://regu.example';
const ENTORNO: Entorno = { GITHUB_TOKEN: 't0ken', FEEDBACK_REPO: 'a/b', ORIGENES_PERMITIDOS: ORIGEN };
const resp = (n: number) => ({ id: `p/m${n}/cuatrimestre`, pregunta: `¿Cuándo se cursa M${n}?`, respuesta: 'Es anual' });
const ENVIO: EnvioDatos = { tipo: 'dato', carrera: 'Ingeniería Mecánica', plan: '2023', respuestas: [resp(1), resp(2), { ...resp(3), detalle: 'según la cátedra' }], sitio_web: '' };

function probar(cuerpo: unknown) {
  const issues: { title: string; body: string; labels: string[] }[] = [];
  const falso = (async (_u: unknown, init?: RequestInit) => {
    issues.push(JSON.parse(String(init!.body)));
    return new Response('{}', { status: 201 });
  }) as typeof fetch;
  const req = new Request('https://regu.example/api/feedback', { method: 'POST', headers: { origin: ORIGEN }, body: JSON.stringify(cuerpo) });
  return manejar(req, ENTORNO, { fetch: falso, limitar: () => true }).then(r => ({ status: r.status, issues }));
}

test('respuestas del cuestionario: un solo issue, legible como tabla, con los ids', async () => {
  const { status, issues } = await probar(ENVIO);
  assert.equal(status, 201);
  assert.equal(issues.length, 1);
  assert.equal(issues[0]!.title, '[Datos de una carrera] Ingeniería Mecánica · 3 respuestas');
  assert.deepEqual(issues[0]!.labels, ['dato']);
  const { body } = issues[0]!;
  for (const parte of ['| Carrera | Ingeniería Mecánica |', '| Plan | 2023 |', '| Pregunta | Respuesta | Detalle | Id |', '| ¿Cuándo se cursa M1? | Es anual |  | p/m1/cuatrimestre |', 'según la cátedra']) assert.ok(body.includes(parte), parte);
  assert.equal((await probar({ ...ENVIO, respuestas: [resp(1)] })).issues[0]!.title, '[Datos de una carrera] Ingeniería Mecánica · 1 respuesta');
});

test('respuestas inválidas: 400 y no se crea nada', async () => {
  const malos = [
    { respuestas: [] }, { respuestas: [resp(1), resp(2), resp(3), resp(4)] }, { respuestas: 'x' }, { respuestas: [null] },
    { respuestas: [{ ...resp(1), respuesta: '  ' }] }, { respuestas: [{ ...resp(1), pregunta: 7 }] }, { respuestas: [{ ...resp(1), id: '' }] },
    { respuestas: [{ ...resp(1), detalle: 7 }] }, { carrera: '' }, { plan: undefined },
  ];
  for (const cambio of malos) {
    const r = await probar({ ...ENVIO, ...cambio });
    assert.equal(r.status, 400, JSON.stringify(cambio));
    assert.equal(r.issues.length, 0);
  }
  assert.equal((await probar({ ...ENVIO, relleno: 'x'.repeat(LIMITES.cuerpoMax) })).status, 400);
  assert.equal(DATOS_MAX_RESPUESTAS, 3);
});

test('recorta, escapa y descarta lo que no se previó; la trampa sigue valiendo', async () => {
  const sucio = { id: 'a|b', pregunta: `@x | [y] ${'z'.repeat(500)}`, respuesta: '  sí \n no ', detalle: '<img>', nota: 'secreto' };
  const { issues } = await probar({ ...ENVIO, respuestas: [sucio], nombre: 'Ana', mensaje: 'secreto', tecnico: { version: 'secreto' } });
  const { body } = issues[0]!;
  assert.ok(!body.includes('secreto') && !body.includes('Ana'));
  assert.ok(body.includes('a\\|b') && body.includes('\\<img\\>') && body.includes('| sí no |') && !body.includes('@x'));
  assert.ok(!body.includes('z'.repeat(LIMITES.contextoMax)));
  const trampa = await probar({ ...ENVIO, sitio_web: 'x' });
  assert.equal(trampa.status, 201);
  assert.equal(trampa.issues.length, 0);
});

test('el cliente manda las respuestas y la API las acepta', async () => {
  let cuerpo = '';
  const pedir = (async (_u: unknown, init?: RequestInit) => { cuerpo = String(init!.body); return new Response('{}', { status: 201 }); }) as typeof fetch;
  assert.equal(await mandarEnvio('/api/feedback', ENVIO, pedir), 'enviado');
  assert.equal((await probar(JSON.parse(cuerpo))).status, 201);
});

test('los tipos de antes y los envíos viejos no cambian', async () => {
  assert.deepEqual(Object.keys(ETIQUETAS), ['error', 'regla', 'idea', 'otro']);
  const viejo = { tipo: 'idea', mensaje: 'una idea muy buena', sitio_web: '' };
  assert.deepEqual(armarIssue(validarEnvio(viejo)!), { title: '[Una idea] una idea muy buena', body: '```text\nuna idea muy buena\n```', labels: ['idea'] });
  assert.equal((await probar(viejo)).issues[0]!.title, '[Una idea] una idea muy buena');
  assert.equal((await probar({ ...viejo, respuestas: ENVIO.respuestas })).issues[0]!.body, '```text\nuna idea muy buena\n```');
  assert.doesNotMatch(readFileSync(new URL('../api/feedback.ts', import.meta.url), 'utf8'), /^import /m);
});
