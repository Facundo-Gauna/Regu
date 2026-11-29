// Inicio «Sobremesa»: las frases se arman con los datos y tienen que leerse bien con 0, 1, muchas y con todo aprobado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluar } from '../src/motor/index.ts';
import { datosEjemplo } from '../src/datos/ejemplo.ts';
import { estadoEnCurso, fraseCarrera, modeloInicio, proximaAccion, textoFrase, type DatosProxima } from '../src/vista/inicio.ts';
import type { ItemLista } from '../src/vista/materias.ts';
import type { Cursada, Evaluacion } from '../src/motor/tipos.ts';
import { aprobada, calendario, plan, usuario } from './ayuda.ts';
import { ConsultaCalendario } from '../src/motor/index.ts';

const cal = new ConsultaCalendario(calendario);
const items = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, nombre: `Materia ${i + 1}` }) as ItemLista);
const base = (cambios: Partial<DatosProxima> = {}): DatosProxima => ({
  vacio: false,
  porCerrar: [],
  inscripcionesFinal: [],
  rendir: [],
  pendientesMesa: [],
  proximo: null,
  paraCursar: [],
  proximoPeriodo: undefined,
  cantidades: { aprobadas: 3, total: 36, cursando: 0, regulares: 0 },
  hoy: '2026-05-12',
  ...cambios,
});
const frase = (d: DatosProxima) => {
  const p = proximaAccion(d);
  return p ? textoFrase(p.frase) : null;
};
const periodo = { id: 'p', tipo: 'turno', desde: '2026-05-25', hasta: '2026-05-29', inscripcionDesde: '2026-05-18', inscripcionHasta: '2026-05-21' } as DatosProxima['proximoPeriodo'];

test('lo próximo: la inscripción a finales abre en N días, mañana, con 1 o varias materias', () => {
  const p = proximaAccion(base({ proximoPeriodo: periodo, rendir: items(2) }))!;
  assert.equal(p.tipo, 'finales-pronto');
  assert.deepEqual(p.frase, { antes: 'En ', cifra: '6 días', despues: ' abre la inscripción a finales.' });
  assert.equal(p.texto, 'El 18/05/2026. Podés rendir 2 materias.');
  assert.equal(frase(base({ proximoPeriodo: periodo, rendir: items(1), hoy: '2026-05-17' })), 'Mañana abre la inscripción a finales.');
  assert.equal(proximaAccion(base({ proximoPeriodo: periodo, rendir: items(1) }))!.texto, 'El 18/05/2026. Podés rendir 1 materia.');
  // Sin materias para rendir pero con promociones para el acta, no dice «0 materias»
  assert.equal(proximaAccion(base({ proximoPeriodo: periodo, pendientesMesa: items(2) }))!.texto, 'El 18/05/2026. Tenés 2 promociones para registrar en mesa.');
  assert.equal(proximaAccion(base({ proximoPeriodo: periodo, pendientesMesa: items(1) }))!.texto, 'El 18/05/2026. Tenés una promoción para registrar en mesa.');
  // Sin nada para rendir no hay frase de finales
  assert.equal(proximaAccion(base({ proximoPeriodo: periodo })), null);
});

test('lo próximo: inscripción a finales abierta, con materias o solo con promociones, y cierre hoy', () => {
  const abierta = [{ periodo: periodo!, cierre: '2026-05-21' }];
  assert.equal(frase(base({ inscripcionesFinal: abierta, rendir: items(1), hoy: '2026-05-19' })), 'La inscripción a finales está abierta: tenés 1 materia para rendir.');
  assert.equal(frase(base({ inscripcionesFinal: abierta, rendir: items(3), hoy: '2026-05-19' })), 'La inscripción a finales está abierta: tenés 3 materias para rendir.');
  assert.equal(frase(base({ inscripcionesFinal: abierta, pendientesMesa: items(1), hoy: '2026-05-19' })), 'La inscripción a finales está abierta: tenés 1 promoción para registrar en una mesa.');
  assert.equal(proximaAccion(base({ inscripcionesFinal: abierta, rendir: items(3), hoy: '2026-05-21' }))!.texto, 'Podés rendir 3 materias. La última inscripción cierra hoy.');
  assert.equal(proximaAccion(base({ inscripcionesFinal: abierta, rendir: items(3), hoy: '2026-05-19' }))!.texto, 'Podés rendir 3 materias. La última inscripción cierra el 21/05/2026.');
  assert.equal(proximaAccion(base({ inscripcionesFinal: abierta, hoy: '2026-05-19' })), null);
});

test('lo próximo: inscripción a cursar, real o estimada, en singular y plural', () => {
  const proximo = (estimada: boolean) => ({ ciclo: 2026, cuatrimestre: '2C' as const, inicio: '2026-08-10', estimado: estimada, ventana: { desde: '2026-07-27', hasta: '2026-08-21', estimada } });
  assert.equal(frase(base({ proximo: proximo(false), paraCursar: items(1), hoy: '2026-08-01' })), 'La inscripción a cursar está abierta: tenés 1 materia para anotarte.');
  assert.equal(frase(base({ proximo: proximo(true), paraCursar: items(4), hoy: '2026-08-01' })), 'La inscripción a cursar debería estar abierta: tenés 4 materias para anotarte.');
  assert.equal(proximaAccion(base({ proximo: proximo(true), paraCursar: items(4), hoy: '2026-08-01' }))!.texto, 'Hasta el 21/08/2026 (fecha estimada). Tenés 4 materias para anotarte.');
  assert.equal(proximaAccion(base({ proximo: proximo(false), hoy: '2026-08-01' })), null);
});

test('lo próximo: cursando, promociones para el acta y nada pendiente', () => {
  assert.equal(frase(base({ cantidades: { aprobadas: 3, total: 36, cursando: 1, regulares: 0 } })), 'Estás cursando 1 materia. ¿Te dieron alguna nota?');
  assert.equal(frase(base({ cantidades: { aprobadas: 3, total: 36, cursando: 2, regulares: 0 } })), 'Estás cursando 2 materias. ¿Te dieron alguna nota?');
  assert.equal(frase(base({ pendientesMesa: items(1) })), 'Tenés 1 promoción para registrar en una mesa.');
  assert.equal(proximaAccion(base({ pendientesMesa: items(1) }))!.titulo, 'Registrá tu promoción en una mesa');
  assert.equal(frase(base({ pendientesMesa: items(2) })), 'Tenés 2 promociones para registrar en una mesa.');
  assert.equal(proximaAccion(base({ pendientesMesa: items(2) }))!.titulo, 'Registrá tus promociones en una mesa');
  assert.equal(proximaAccion(base()), null);
});

test('lo próximo: sin datos no hay frase; con todo aprobado lo dice sin inventar', () => {
  assert.equal(proximaAccion(base({ vacio: true, rendir: items(2), proximoPeriodo: periodo })), null);
  const todo = proximaAccion(base({ cantidades: { aprobadas: 36, total: 36, cursando: 0, regulares: 0 } }))!;
  assert.equal(todo.tipo, 'carrera-completa');
  assert.deepEqual(todo.frase, { antes: 'Aprobaste las ', cifra: '36 materias', despues: ' obligatorias del plan.' });
  assert.equal(todo.destino, 'progreso');
  assert.equal(frase(base({ cantidades: { aprobadas: 1, total: 1, cursando: 0, regulares: 0 } })), 'Aprobaste la única materia obligatoria del plan.');
  // Un plan vacío no cuenta como carrera terminada
  assert.equal(proximaAccion(base({ cantidades: { aprobadas: 0, total: 0, cursando: 0, regulares: 0 } })), null);
});

test('lo próximo con datos reales: el ejemplo a 15 días de la inscripción, y todas las obligatorias aprobadas', () => {
  const d = datosEjemplo();
  const p = modeloInicio(evaluar(plan, calendario, d, '2026-11-24'), d, plan, cal, '2026-11-24').proxima!;
  assert.equal(textoFrase(p.frase), 'En 15 días abre la inscripción a finales.');
  const obligatorias = plan.materias.map(m => m.id);
  const todas = usuario(obligatorias.map(id => aprobada(id, '2025-12-10', 8, 'directa')));
  const m = modeloInicio(evaluar(plan, calendario, todas, '2026-05-12'), todas, plan, cal, '2026-05-12');
  assert.equal(m.cantidades.aprobadas, m.cantidades.total);
  assert.equal(textoFrase(m.proxima!.frase), `Aprobaste las ${m.cantidades.total} materias obligatorias del plan.`);
  assert.equal(fraseCarrera(m.cantidades.aprobadas, m.cantidades.total), 'Tu carrera, completa');
});

test('tu carrera: la frase acompaña el avance sin exagerar', () => {
  assert.equal(fraseCarrera(0, 0), 'Tu carrera');
  assert.equal(fraseCarrera(0, 36), 'Tu carrera, por arrancar');
  assert.equal(fraseCarrera(1, 36), 'Tu carrera, en marcha');
  assert.equal(fraseCarrera(9, 36), 'Tu carrera, un cuarto adentro');
  assert.equal(fraseCarrera(18, 36), 'Tu carrera, por la mitad');
  assert.equal(fraseCarrera(27, 36), 'Tu carrera, en la recta final');
  assert.equal(fraseCarrera(35, 36), 'Tu carrera, en la recta final');
  assert.equal(fraseCarrera(36, 36), 'Tu carrera, completa');
});

test('tu cursada: cada materia lleva una insignia con ícono y texto que describe las notas, sin prometer', () => {
  const ev = (id: string, nota: number | null): Evaluacion => ({ id, nombre: id, tipo: 'parcial', nota });
  const c = (...notas: (number | null)[]) => ({ ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando', evaluaciones: notas.map((n, i) => ev(`p${i}`, n)) }) as Cursada;
  const sin = (cursada: Cursada) => estadoEnCurso({ cursada, porCerrar: null });
  assert.deepEqual(sin(c()), { etiqueta: 'Sin notas', icono: 'play', tono: 'cursando' });
  assert.deepEqual(sin(c(null)), { etiqueta: 'Sin notas', icono: 'play', tono: 'cursando' });
  assert.deepEqual(sin(c(9)), { etiqueta: 'Nota de promoción', icono: 'check', tono: 'aprobada' });
  assert.deepEqual(sin(c(9, 8)), { etiqueta: 'Notas de promoción', icono: 'check', tono: 'aprobada' });
  assert.deepEqual(sin(c(6)), { etiqueta: 'Nota de regular', icono: 'mitad', tono: 'regular' });
  assert.deepEqual(sin(c(9, 6)), { etiqueta: 'Notas de regular o más', icono: 'mitad', tono: 'regular' });
  assert.deepEqual(sin(c(9, 3)), { etiqueta: '1 nota baja', icono: 'alerta', tono: 'recursar' });
  assert.deepEqual(sin(c(2, 3)), { etiqueta: '2 notas bajas', icono: 'alerta', tono: 'recursar' });
  const porCerrar = { materiaId: 'x', cursadaId: 'y', fin: '2026-07-03', enEspera: false } as unknown as Parameters<typeof estadoEnCurso>[0]['porCerrar'];
  assert.equal(estadoEnCurso({ cursada: c(9), porCerrar }).etiqueta, 'Terminó');
  assert.equal(estadoEnCurso({ cursada: c(9), porCerrar: { ...porCerrar!, enEspera: true } }).etiqueta, 'Esperando el resultado');
});
