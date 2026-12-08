// Importar de autogestión y del campus: lectores puros de cada página, con ejemplos sintéticos (misma estructura, datos inventados).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerCampus, MOTIVOS } from '../src/vista/importar/campus.ts';
import { leerExamenes, leerCursando } from '../src/vista/importar/autogestion.ts';
import { detectarPagina, MENSAJES_PAGINA } from '../src/vista/importar/detectar.ts';
import { emparejarMateria, limpiarNombreCurso } from '../src/vista/importar/materias.ts';
import { parsearHtml, textoDe } from '../src/vista/importar/html.ts';
import type { Plan } from '../src/motor/tipos.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixture = (n: string) => readFileSync(join(raiz, 'test/fixtures/importar', n), 'utf8');
const plan: Plan = JSON.parse(readFileSync(join(raiz, 'datos/planes/utn-frvm-isi-2023.json'), 'utf8'));
const opciones = [...plan.materias, ...plan.electivas].map(m => ({ id: m.id, nombre: m.nombre }));

// ---------- HTML ----------

test('html: lee HTML tolerante (atributos sin comillas, <br>, <p> sin cerrar) y el texto omite menús y textos ocultos', () => {
  const r = parsearHtml('<div data-x=3><p>uno<p>dos<br>tres</div><td>8,5<div class="action-menu"><span class="sr-only">Acciones</span>Ver</div></td><script>no</script>');
  assert.equal(textoDe(r), 'uno dos tres 8,5');
});

// ---------- Campus ----------

test('campus con ponderación: importa nota y peso, usa el porcentaje si el rango no es 0–10 y separa lo ignorado de lo que no se puede importar', () => {
  const r = leerCampus(fixture('campus-ponderado.html'));
  assert.ok(r);
  assert.equal(r.curso, 'Física I 2026 - Sistemas');
  assert.equal(r.ciclo, 2026);
  assert.deepEqual(r.items, [
    { categoria: null, nombre: 'Primer parcial', tipo: 'parcial', nota: 7.5, peso: 10 },
    { categoria: null, nombre: 'Informe de laboratorio', tipo: 'otra', nota: 6.4, peso: 20 },
  ]);
  assert.deepEqual(r.ignorados, [
    { nombre: 'Primer parcial - Comisión 2', motivo: MOTIVOS.otraComision },
    { nombre: 'Recuperatorio primer parcial', motivo: MOTIVOS.sinNota },
  ]);
  assert.deepEqual(r.noImportables, [
    { nombre: 'Trabajo práctico 2', valor: '0,00', motivo: 'No se puede importar: queda 0 sobre 10 y Regu guarda notas de 1 a 10' },
    { nombre: 'Práctico de cinemática', valor: '4,00', motivo: 'No se puede importar: queda 0,4 sobre 10 y Regu guarda notas de 1 a 10' },
  ]);
  assert.deepEqual(r.estado, []);
  assert.deepEqual(r.totales, [{ nombre: 'Total del curso', valor: '73,19' }]);
});

test('campus con «Estado Academico»: categorías, fechas en el nombre, estado y totales solo como información; asistencia ignorada', () => {
  const r = leerCampus(fixture('campus-estado.html'));
  assert.ok(r);
  assert.equal(r.curso, 'Logica y Estructuras Discretas 2026');
  assert.equal(r.ciclo, 2026);
  assert.deepEqual(r.items, [
    { categoria: 'Cuestionarios', nombre: '1° Cuestionario (14-Abr-2026)', tipo: 'otra', nota: 5, fecha: '2026-04-14' },
    { categoria: 'Cuestionarios', nombre: '2° Cuestionario (05-May-2026) - Parte1', tipo: 'otra', nota: 8.5, fecha: '2026-05-05' },
    { categoria: null, nombre: 'Parcial integrador', tipo: 'parcial', nota: 9 },
  ]);
  assert.deepEqual(r.estado, [{ nombre: 'Estado Academico', valor: 'Promociona' }]);
  assert.deepEqual(r.totales, [
    { nombre: 'Total Cuestionarios', valor: '7' },
    { nombre: 'Nota final', valor: '8' },
    { nombre: 'Total del curso', valor: 'Promocion Directa' },
  ]);
  assert.deepEqual(r.ignorados, [
    { nombre: '3° Cuestionario', motivo: MOTIVOS.sinNota },
    { nombre: 'Asistencia', motivo: MOTIVOS.asistencia },
  ]);
  assert.deepEqual(r.noImportables, []);
});

test('campus: una página sin la tabla de calificaciones no se lee como campus', () => {
  assert.equal(leerCampus('<html><title>Otra cosa</title><table class="otra"></table></html>'), null);
});

// ---------- Autogestión: exámenes rendidos ----------

const finalesEsperados = [
  { materia: 'Inglés I', fecha: '2025-12-15', nota: 7, resultado: 'aprobado' },
  { materia: 'Análisis Matemático I', fecha: '2026-02-20', nota: 4, resultado: 'insuficiente' },
  { materia: 'Analisis Matematico I', fecha: '2026-03-10', nota: 6, resultado: 'aprobado' },
];
const finalesNoImportables = [{ nombre: 'Física I (22-07-2026)', valor: '0 (Cero)', motivo: 'No se puede importar: nota 0 y Regu guarda notas de 1 a 10' }];

test('exámenes rendidos separados por tabulaciones: fecha a AAAA-MM-DD, «9 (Nueve)» a 9, aprobado desde 6', () => {
  const r = leerExamenes(fixture('examenes-tabs.txt'));
  assert.deepEqual(r.finales, finalesEsperados);
  assert.deepEqual(r.noImportables, finalesNoImportables);
});

test('exámenes rendidos con un valor por línea y el menú de autogestión pegado: mismo resultado', () => {
  const r = leerExamenes(fixture('examenes-lineas.txt'));
  assert.deepEqual(r.finales, finalesEsperados);
  assert.deepEqual(r.noImportables, finalesNoImportables);
});

test('exámenes rendidos: una fecha imposible no se importa y se dice', () => {
  const r = leerExamenes('Fecha\tMateria\tNota\n31-02-2026\tFísica I\t8 (Ocho)');
  assert.deepEqual(r.finales, []);
  assert.deepEqual(r.noImportables, [{ nombre: 'Física I (31-02-2026)', valor: '8 (Ocho)', motivo: 'No se puede importar: la fecha no existe' }]);
});

// ---------- Autogestión: materias cursando ----------

test('materias cursando: materia, plan y ciclo; las notas solo como información; las faltas no se importan', () => {
  const r = leerCursando(fixture('cursando.txt'));
  assert.deepEqual(r.materias, [
    { materia: 'Arquitectura de Computadoras', plan: 2023, ciclo: 2026, notas: [] },
    { materia: 'Sistemas y Procesos de Negocio', plan: 2023, ciclo: 2026, notas: ['Primer parcial: 7'] },
  ]);
});

test('materias cursando: el nombre en la misma línea que el plan también se lee', () => {
  const r = leerCursando('Física I Plan: 2023 - Año Cursado: 2026\nNotas 0\nNo hay datos disponibles.\nFaltas 0');
  assert.deepEqual(r.materias, [{ materia: 'Física I', plan: 2023, ciclo: 2026, notas: [] }]);
});

// ---------- Detección ----------

test('detección por contenido: campus, exámenes, cursando; analíticas e inscripción no se importan', () => {
  assert.equal(detectarPagina(fixture('campus-ponderado.html')), 'campus');
  assert.equal(detectarPagina(fixture('examenes-tabs.txt')), 'examenes');
  assert.equal(detectarPagina(fixture('examenes-lineas.txt')), 'examenes');
  assert.equal(detectarPagina(fixture('cursando.txt')), 'cursando');
  assert.equal(detectarPagina(fixture('analiticas.txt')), 'analiticas');
  assert.equal(detectarPagina('<html><body><h1>Analítica</h1><iframe src="https://metabase.ejemplo/embed"></iframe></body></html>'), 'analiticas');
  assert.equal(detectarPagina(fixture('inscripcion.txt')), 'inscripcion');
  assert.equal(detectarPagina('hola'), 'desconocida');
  assert.match(MENSAJES_PAGINA.analiticas, /no hay nada para importar/);
  assert.match(MENSAJES_PAGINA.inscripcion, /no hay nada para importar/);
});

// ---------- Materias del plan ----------

test('nombre del curso: sin año, sin carrera y sin comisión', () => {
  assert.equal(limpiarNombreCurso('Física I 2026 - Sistemas'), 'Física I');
  assert.equal(limpiarNombreCurso('Inglés II - Comisión 3'), 'Inglés II');
  assert.equal(limpiarNombreCurso('Algoritmos y Estructura de Datos 2026'), 'Algoritmos y Estructura de Datos');
});

test('emparejar con el plan: exacto sin tildes ni mayúsculas; Estructura/Negocio parecido (a revisar); romanos distintos; sin coincidencia null', () => {
  assert.deepEqual(emparejarMateria('Física I 2026 - Sistemas', opciones), { id: 'fisica-1', exacto: true });
  assert.deepEqual(emparejarMateria('Logica y Estructuras Discretas 2026', opciones), { id: 'logica-estructuras-discretas', exacto: true });
  assert.deepEqual(emparejarMateria('ANALISIS MATEMATICO I', opciones), { id: 'analisis-matematico-1', exacto: true });
  assert.deepEqual(emparejarMateria('Algoritmos y Estructura de Datos 2026', opciones), { id: 'algoritmos-estructuras-datos', exacto: false });
  assert.deepEqual(emparejarMateria('Sistemas y Procesos de Negocio', opciones), { id: 'sistemas-procesos-negocio', exacto: false });
  assert.deepEqual(emparejarMateria('Inglés I', opciones), { id: 'ingles-1', exacto: true });
  assert.deepEqual(emparejarMateria('Inglés II Comisión 3', opciones), { id: 'ingles-2', exacto: true });
  assert.deepEqual(emparejarMateria('Química General', opciones), { id: null, exacto: false });
});
