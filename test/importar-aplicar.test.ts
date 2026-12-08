// Importar de autogestión y del campus: de lo leído a los datos del usuario, con las acciones de siempre y sin pisar nada.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DatosUsuario, Plan } from '../src/motor/tipos.ts';
import { usuarioVacio } from '../src/datos/backup.ts';
import { calcularEstado } from '../src/motor/estado.ts';
import { aplicarImportacion, decisionInicial, leerPagina, revisarMateria, validarImportacion, AVISO_FINALES, type Decision, type MateriaImportada } from '../src/vista/importar/propuesta.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixture = (n: string) => readFileSync(join(raiz, 'test/fixtures/importar', n), 'utf8');
const plan: Plan = JSON.parse(readFileSync(join(raiz, 'datos/planes/utn-frvm-isi-2023.json'), 'utf8'));
const vacio = (): DatosUsuario => usuarioVacio(plan.id, 'utn-frvm-2026-27', 2025);
const ids = () => { let n = 0; return () => `imp${++n}`; };
const todo = (ms: MateriaImportada[], cambiar: (m: MateriaImportada, d: Decision) => Decision = (_m, d) => d) => ms.map(m => ({ m, d: cambiar(m, decisionInicial(m, plan)) }));
const materia = (d: DatosUsuario, id: string) => d.materias.find(m => m.materiaId === id);

test('exámenes rendidos: agrega los finales con su resultado; el aprobado deja la materia aprobada; nota 0 queda afuera', () => {
  const l = leerPagina(fixture('examenes-tabs.txt'), plan, 2026);
  assert.equal(l.tipo, 'examenes');
  assert.deepEqual(l.materias.map(m => [m.nombre, m.sugerida]), [
    ['Inglés I', { id: 'ingles-1', exacto: true }],
    ['Análisis Matemático I', { id: 'analisis-matematico-1', exacto: true }],
  ]);
  assert.deepEqual(l.noImportables.map(f => f.nombre), ['Física I (22-07-2026)']);
  const antes = vacio();
  const copia = structuredClone(antes);
  const d = aplicarImportacion(antes, todo(l.materias), ids());
  assert.deepEqual(antes, copia, 'no toca los datos de entrada');
  assert.deepEqual(materia(d, 'ingles-1'), { materiaId: 'ingles-1', cursadas: [], finales: [{ fecha: '2025-12-15', resultado: 'aprobado', nota: 7 }] });
  assert.deepEqual(materia(d, 'analisis-matematico-1')?.finales, [
    { fecha: '2026-02-20', resultado: 'insuficiente', nota: 4 },
    { fecha: '2026-03-10', resultado: 'aprobado', nota: 6 },
  ]);
  assert.equal(materia(d, 'fisica-1'), undefined);
  assert.equal(calcularEstado('ingles-1', materia(d, 'ingles-1'), '2026-12-07', 2026).estado, 'aprobada');
  assert.equal(calcularEstado('analisis-matematico-1', materia(d, 'analisis-matematico-1'), '2026-12-07', 2026).estado, 'aprobada');
  assert.match(AVISO_FINALES, /a confirmar/);
  assert.match(AVISO_FINALES, /ausente/i);
  const v = validarImportacion(d, plan);
  assert.equal(v.ok, true);
});

test('exámenes: un final de la misma fecha con otra nota es un choque y por defecto se conserva lo tuyo; si elegís lo importado, se reemplaza', () => {
  const l = leerPagina(fixture('examenes-tabs.txt'), plan, 2026);
  const mios: DatosUsuario = { ...vacio(), materias: [{ materiaId: 'ingles-1', cursadas: [], finales: [{ fecha: '2025-12-15', resultado: 'aprobado', nota: 9 }] }] };
  const ingles = l.materias.find(m => m.sugerida.id === 'ingles-1')!;
  const r = revisarMateria(ingles, decisionInicial(ingles, plan), mios);
  assert.deepEqual(r.finales.map(f => f.estado), ['choque']);
  const conservado = aplicarImportacion(mios, todo([ingles]), ids());
  assert.deepEqual(materia(conservado, 'ingles-1'), materia(mios, 'ingles-1'));
  const reemplazado = aplicarImportacion(mios, todo([ingles], (m, d) => ({ ...d, elecciones: { [m.finales[0]!.clave]: 'importado' } })), ids());
  assert.deepEqual(materia(reemplazado, 'ingles-1')?.finales, [{ fecha: '2025-12-15', resultado: 'aprobado', nota: 7 }]);
});

test('exámenes: el mismo final ya cargado no se duplica, y una promoción ya cargada choca con un final aprobado', () => {
  const l = leerPagina(fixture('examenes-tabs.txt'), plan, 2026);
  const ingles = l.materias.find(m => m.sugerida.id === 'ingles-1')!;
  const igual: DatosUsuario = { ...vacio(), materias: [{ materiaId: 'ingles-1', cursadas: [], finales: [{ fecha: '2025-12-15', resultado: 'aprobado', nota: 7 }] }] };
  assert.deepEqual(revisarMateria(ingles, decisionInicial(ingles, plan), igual).finales.map(f => f.estado), ['igual']);
  assert.deepEqual(aplicarImportacion(igual, todo([ingles]), ids()), igual);
  const promo: DatosUsuario = { ...vacio(), materias: [{ materiaId: 'ingles-1', cursadas: [], finales: [], aprobacion: { forma: 'directa', nota: 9, fecha: '2025-11-30' } }] };
  assert.deepEqual(revisarMateria(ingles, decisionInicial(ingles, plan), promo).finales.map(f => f.estado), ['choque']);
  assert.deepEqual(aplicarImportacion(promo, todo([ingles]), ids()), promo);
});

test('campus: crea la cursada 2026 en el cuatrimestre del plan, en curso, con las notas, el peso y la fecha; nada del estado ni del total', () => {
  const l = leerPagina(fixture('campus-estado.html'), plan, 2026);
  assert.equal(l.tipo, 'campus');
  assert.equal(l.materias.length, 1);
  const m = l.materias[0]!;
  assert.deepEqual(m.sugerida, { id: 'logica-estructuras-discretas', exacto: true });
  assert.deepEqual(decisionInicial(m, plan), { materiaId: 'logica-estructuras-discretas', cuatrimestre: '2C', elecciones: {} });
  assert.deepEqual(m.estado, [{ nombre: 'Estado Academico', valor: 'Promociona' }]);
  const d = aplicarImportacion(vacio(), todo(l.materias), ids());
  assert.deepEqual(materia(d, 'logica-estructuras-discretas'), {
    materiaId: 'logica-estructuras-discretas',
    finales: [],
    cursadas: [{
      id: '2026-2C', ciclo: 2026, cuatrimestre: '2C', resultado: 'cursando',
      evaluaciones: [
        { id: 'imp1', nombre: '1° Cuestionario (14-Abr-2026)', tipo: 'otra', nota: 5, fecha: '2026-04-14' },
        { id: 'imp2', nombre: '2° Cuestionario (05-May-2026) - Parte1', tipo: 'otra', nota: 8.5, fecha: '2026-05-05' },
        { id: 'imp3', nombre: 'Parcial integrador', tipo: 'parcial', nota: 9 },
      ],
    }],
  });
  assert.equal(validarImportacion(d, plan).ok, true);
  // Las que la persona saca de la lista no se importan
  const sinUna = aplicarImportacion(vacio(), todo(l.materias, (x, dd) => ({ ...dd, omitir: [x.evaluaciones[1]!.clave] })), ids());
  assert.deepEqual(materia(sinUna, 'logica-estructuras-discretas')?.cursadas[0]?.evaluaciones?.map(e => e.nombre), ['1° Cuestionario (14-Abr-2026)', 'Parcial integrador']);
});

test('campus: usa la cursada que ya tenés ese año; una nota con el mismo nombre y otro valor choca y se conserva la tuya', () => {
  const l = leerPagina(fixture('campus-ponderado.html'), plan, 2026);
  const m = l.materias[0]!;
  assert.deepEqual(m.sugerida, { id: 'fisica-1', exacto: true });
  const mios: DatosUsuario = { ...vacio(), materias: [{ materiaId: 'fisica-1', finales: [], cursadas: [{ id: '2026-1C', ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando', evaluaciones: [{ id: 'mia', nombre: 'Primer parcial', tipo: 'parcial', nota: 8 }] }] }] };
  const r = revisarMateria(m, decisionInicial(m, plan), mios);
  assert.deepEqual(r.cursada, { ciclo: 2026, cuatrimestre: '1C', existente: true });
  assert.deepEqual(r.evaluaciones.map(e => [e.item.nombre, e.estado]), [['Primer parcial', 'choque'], ['Informe de laboratorio', 'nueva']]);
  const d = aplicarImportacion(mios, todo(l.materias), ids());
  assert.deepEqual(materia(d, 'fisica-1')?.cursadas, [{
    id: '2026-1C', ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando',
    evaluaciones: [
      { id: 'mia', nombre: 'Primer parcial', tipo: 'parcial', nota: 8 },
      { id: 'imp1', nombre: 'Informe de laboratorio', tipo: 'otra', nota: 6.4, peso: 20 },
    ],
  }]);
  const pisado = aplicarImportacion(mios, todo(l.materias, (x, dd) => ({ ...dd, elecciones: { [x.evaluaciones[0]!.clave]: 'importado' } })), ids());
  assert.deepEqual(materia(pisado, 'fisica-1')?.cursadas[0]?.evaluaciones?.[0], { id: 'mia', nombre: 'Primer parcial', tipo: 'parcial', nota: 7.5, peso: 10 });
  assert.equal(validarImportacion(d, plan).ok, true);
});

test('materias cursando: cursada en curso con el cuatrimestre del plan; sin cambios si ya la tenés; la materia elegida a mano manda', () => {
  const l = leerPagina(fixture('cursando.txt'), plan, 2026);
  assert.equal(l.tipo, 'cursando');
  assert.deepEqual(l.materias.map(m => [m.nombre, m.sugerida, m.ciclo, m.notas]), [
    ['Arquitectura de Computadoras', { id: 'arquitectura-computadoras', exacto: true }, 2026, []],
    ['Sistemas y Procesos de Negocio', { id: 'sistemas-procesos-negocio', exacto: false }, 2026, ['Primer parcial: 7']],
  ]);
  const mios: DatosUsuario = { ...vacio(), materias: [{ materiaId: 'arquitectura-computadoras', finales: [], cursadas: [{ id: '2026-2C', ciclo: 2026, cuatrimestre: '2C', resultado: 'regular', fechaResultado: '2026-11-27' }] }] };
  const d = aplicarImportacion(mios, todo(l.materias), ids());
  assert.deepEqual(materia(d, 'arquitectura-computadoras'), materia(mios, 'arquitectura-computadoras'));
  assert.deepEqual(materia(d, 'sistemas-procesos-negocio')?.cursadas, [{ id: '2026-anual', ciclo: 2026, cuatrimestre: 'anual', resultado: 'cursando' }]);
  // Cambiar la materia sugerida por otra
  const otra = aplicarImportacion(vacio(), todo(l.materias.slice(1), (_m, dd) => ({ ...dd, materiaId: 'economia', cuatrimestre: '1C' })), ids());
  assert.deepEqual(otra.materias.map(m => [m.materiaId, m.cursadas.map(c => c.id)]), [['economia', ['2026-1C']]]);
});

test('una materia sin coincidencia en el plan no se importa hasta que elijas cuál es', () => {
  const l = leerPagina('Fecha\tMateria\tNota\n12-07-2026\tQuímica General\t9 (Nueve)', plan, 2026);
  assert.deepEqual(l.materias.map(m => m.sugerida), [{ id: null, exacto: false }]);
  const antes = vacio();
  assert.deepEqual(aplicarImportacion(antes, todo(l.materias), ids()), antes);
});

test('analíticas e inscripción: nada para importar y un mensaje que lo dice', () => {
  for (const f of ['analiticas.txt', 'inscripcion.txt']) {
    const l = leerPagina(fixture(f), plan, 2026);
    assert.deepEqual(l.materias, []);
    assert.match(l.mensaje ?? '', /no hay nada para importar/);
  }
});
