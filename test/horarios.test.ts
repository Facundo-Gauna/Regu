// Horarios de cursada y superposición (0.3, T2 / S3): la persona carga a mano los días y horas de cada cursada y la app
// avisa si dos cursadas vigentes del mismo período se pisan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Cursada, DatosUsuario, FranjaHoraria } from '../src/motor/tipos.ts';
import { evaluar, ConsultaCalendario } from '../src/motor/index.ts';
import * as A from '../src/datos/acciones.ts';
import { crearBackup, leerBackup, leerBackupTexto, serializarBackup } from '../src/datos/backup.ts';
import { datosEjemplo } from '../src/datos/ejemplo.ts';
import {
  periodosSeSuperponen, franjasSeSuperponen, superposiciones, superposicionesVigentes, textoSuperposicion, validarFranja, type CursadaConNombre,
} from '../src/vista/horarios.ts';
import { modeloInicio } from '../src/vista/inicio.ts';
import { planificar } from '../src/vista/planificador.ts';
import { calendario, plan } from './ayuda.ts';

const f = (dia: FranjaHoraria['dia'], inicio: string, fin: string): FranjaHoraria => ({ dia, inicio, fin });
const cur = (ciclo: number, cuatrimestre: Cursada['cuatrimestre'], horarios: FranjaHoraria[], resultado: Cursada['resultado'] = 'cursando'): Cursada =>
  ({ id: `${ciclo}-${cuatrimestre}`, ciclo, cuatrimestre, resultado, horarios });
const con = (materiaId: string, nombre: string, cursada: Cursada): CursadaConNombre => ({ materiaId, nombre, cursada });

// ---------- Franjas ----------

test('franjas contiguas (10:00–12:00 y 12:00–14:00) no se pisan', () => {
  assert.equal(franjasSeSuperponen(f('lun', '10:00', '12:00'), f('lun', '12:00', '14:00')), false);
  assert.equal(franjasSeSuperponen(f('lun', '12:00', '14:00'), f('lun', '10:00', '12:00')), false);
});

test('la misma hora se pisa, y también una franja que empieza antes de que termine la otra', () => {
  assert.equal(franjasSeSuperponen(f('mar', '18:00', '20:00'), f('mar', '18:00', '20:00')), true);
  assert.equal(franjasSeSuperponen(f('mar', '18:00', '20:00'), f('mar', '19:30', '21:00')), true);
  assert.equal(franjasSeSuperponen(f('mar', '08:00', '12:00'), f('mar', '09:00', '10:00')), true);
});

test('otro día nunca se pisa, aunque la hora sea la misma', () => {
  assert.equal(franjasSeSuperponen(f('lun', '18:00', '20:00'), f('mar', '18:00', '20:00')), false);
  assert.equal(franjasSeSuperponen(f('vie', '08:00', '23:00'), f('sab', '08:00', '23:00')), false);
});

// ---------- Períodos ----------

test('períodos: mismo ciclo y cuatrimestre, y la anual pisa los dos cuatrimestres', () => {
  assert.equal(periodosSeSuperponen({ ciclo: 2026, cuatrimestre: '1C' }, { ciclo: 2026, cuatrimestre: '1C' }), true);
  assert.equal(periodosSeSuperponen({ ciclo: 2026, cuatrimestre: 'anual' }, { ciclo: 2026, cuatrimestre: '1C' }), true);
  assert.equal(periodosSeSuperponen({ ciclo: 2026, cuatrimestre: '2C' }, { ciclo: 2026, cuatrimestre: 'anual' }), true);
  assert.equal(periodosSeSuperponen({ ciclo: 2026, cuatrimestre: 'anual' }, { ciclo: 2026, cuatrimestre: 'anual' }), true);
  assert.equal(periodosSeSuperponen({ ciclo: 2026, cuatrimestre: '1C' }, { ciclo: 2026, cuatrimestre: '2C' }), false);
  assert.equal(periodosSeSuperponen({ ciclo: 2026, cuatrimestre: '1C' }, { ciclo: 2027, cuatrimestre: '1C' }), false);
  assert.equal(periodosSeSuperponen({ ciclo: 2026, cuatrimestre: 'anual' }, { ciclo: 2027, cuatrimestre: '1C' }), false);
});

// ---------- Superposición entre cursadas ----------

test('dos cursadas que se pisan: nombra las dos materias, el día y el rato en común', () => {
  const s = superposiciones([
    con('fisica-2', 'Física II', cur(2026, '2C', [f('lun', '10:00', '12:00'), f('jue', '18:00', '20:00')])),
    con('comunicacion-datos', 'Comunicación de Datos', cur(2026, '2C', [f('jue', '19:00', '21:00')])),
  ]);
  assert.equal(s.length, 1);
  assert.deepEqual(s[0], {
    a: { materiaId: 'fisica-2', nombre: 'Física II' },
    b: { materiaId: 'comunicacion-datos', nombre: 'Comunicación de Datos' },
    dia: 'jue',
    inicio: '19:00',
    fin: '20:00',
  });
  assert.equal(textoSuperposicion(s[0]!), 'Física II y Comunicación de Datos se pisan el jueves de 19:00 a 20:00.');
});

test('una anual se pisa con una del 1.er y con una del 2.º cuatrimestre del mismo año', () => {
  const s = superposiciones([
    con('anual', 'Diseño', cur(2026, 'anual', [f('mie', '18:00', '20:00')])),
    con('primero', 'Economía', cur(2026, '1C', [f('mie', '19:00', '21:00')])),
    con('segundo', 'Física II', cur(2026, '2C', [f('mie', '17:00', '18:30')])),
  ]);
  assert.deepEqual(s.map(x => [x.a.materiaId, x.b.materiaId, x.inicio, x.fin]), [
    ['anual', 'primero', '19:00', '20:00'],
    ['anual', 'segundo', '18:00', '18:30'],
  ]);
});

test('sin superposición: contiguas, otro día, otro cuatrimestre, otro año o sin horarios', () => {
  assert.deepEqual(superposiciones([
    con('a', 'A', cur(2026, '1C', [f('lun', '10:00', '12:00')])),
    con('b', 'B', cur(2026, '1C', [f('lun', '12:00', '14:00'), f('mar', '10:00', '12:00')])),
    con('c', 'C', cur(2026, '2C', [f('lun', '10:00', '12:00')])),
    con('d', 'D', cur(2027, '1C', [f('lun', '10:00', '12:00')])),
    con('e', 'E', { id: '2026-1C', ciclo: 2026, cuatrimestre: '1C', resultado: 'cursando' }),
  ]), []);
});

test('dos franjas de la misma materia no cuentan como superposición', () => {
  assert.deepEqual(superposiciones([
    con('a', 'A', cur(2026, '1C', [f('lun', '10:00', '12:00'), f('lun', '11:00', '13:00')])),
  ]), []);
});

test('vigentes: solo las cursadas en curso del ciclo actual o siguientes, y no las que esperan el resultado', () => {
  const d = datosEjemplo();
  const nombre = (id: string) => plan.materias.find(m => m.id === id)?.nombre ?? id;
  let x = A.fijarHorarios(d, 'fisica-2', '2026-2C', [f('lun', '10:00', '12:00')]);
  x = A.fijarHorarios(x, 'comunicacion-datos', '2026-2C', [f('lun', '11:00', '13:00')]);
  const s = superposicionesVigentes(x, nombre, 2026);
  assert.equal(s.length, 1);
  assert.equal(textoSuperposicion(s[0]!), `${nombre('fisica-2')} y ${nombre('comunicacion-datos')} se pisan el lunes de 11:00 a 12:00.`);
  // Si una ya terminó y espera el resultado, ya no se cursa: no se avisa
  assert.deepEqual(superposicionesVigentes(A.marcarEnEspera(x, 'fisica-2', '2026-2C', '2026-11-28'), nombre, 2026), []);
  // Una cursada de un año anterior no cuenta
  assert.deepEqual(superposicionesVigentes(x, nombre, 2027), []);
  // Cerrada como regular tampoco
  const cerrada = A.agregarCursada(x, 'fisica-2', { ciclo: 2026, cuatrimestre: '2C', resultado: 'regular', fechaResultado: '2026-11-27' });
  assert.deepEqual(superposicionesVigentes(cerrada, nombre, 2026), []);
});

// ---------- Validación ----------

test('validación: una franja con fin igual o anterior al inicio se rechaza', () => {
  assert.equal(validarFranja(f('lun', '10:00', '12:00')), null);
  assert.equal(validarFranja(f('lun', '12:00', '12:00')), 'La hora de fin tiene que ser después de la de inicio');
  assert.equal(validarFranja(f('lun', '14:00', '12:00')), 'La hora de fin tiene que ser después de la de inicio');
  assert.equal(validarFranja({ dia: 'dom', inicio: '10:00', fin: '12:00' }), 'Elegí un día de lunes a sábado');
  assert.equal(validarFranja({ dia: 'lun', inicio: '25:00', fin: '26:00' }), 'Escribí la hora como 18:30');
  assert.equal(validarFranja({ dia: 'lun', inicio: '8:00', fin: '10:00' }), 'Escribí la hora como 18:30');
});

test('validación: el backup con una franja inválida no se importa y dice dónde está el error', () => {
  const b = crearBackup(A.fijarHorarios(datosEjemplo(), 'fisica-2', '2026-2C', [f('lun', '10:00', '12:00')])) as unknown as { datos: DatosUsuario };
  const c = b.datos.materias.find(m => m.materiaId === 'fisica-2')!.cursadas[0]!;
  c.horarios = [f('lun', '12:00', '10:00')];
  const r = leerBackup(b);
  assert.ok(!r.ok);
  assert.ok(r.errores.some(e => /horarios\[0\].*fin tiene que ser después/.test(e)), r.errores.join('\n'));
  (c as unknown as { horarios: unknown }).horarios = 'lunes';
  const r2 = leerBackup(b);
  assert.ok(!r2.ok);
  assert.ok(r2.errores.some(e => /horarios: debe ser una lista/.test(e)), r2.errores.join('\n'));
});

// ---------- Acciones y backup ----------

test('fijarHorarios guarda, reemplaza y con una lista vacía saca los horarios; volver a guardar la cursada los conserva', () => {
  const d = A.fijarHorarios(datosEjemplo(), 'fisica-2', '2026-2C', [f('lun', '10:00', '12:00')]);
  const hs = (x: DatosUsuario) => x.materias.find(m => m.materiaId === 'fisica-2')!.cursadas.find(c => c.id === '2026-2C')!.horarios;
  assert.deepEqual(hs(d), [f('lun', '10:00', '12:00')]);
  const cerrada = A.declararResultado(d, 'fisica-2', { resultado: 'regular', fecha: '2026-11-27' });
  assert.deepEqual(hs(cerrada), [f('lun', '10:00', '12:00')]);
  const vacia = A.fijarHorarios(d, 'fisica-2', '2026-2C', []);
  assert.equal(hs(vacia), undefined);
  assert.ok(!('horarios' in vacia.materias.find(m => m.materiaId === 'fisica-2')!.cursadas.find(c => c.id === '2026-2C')!));
});

test('backup: una cursada con horarios sobrevive a exportar e importar', () => {
  const d = A.fijarHorarios(datosEjemplo(), 'fisica-2', '2026-2C', [f('lun', '10:00', '12:00'), f('jue', '18:30', '20:15')]);
  const b = crearBackup(d);
  // Una app anterior a la estructura (versión 1) descartaría los horarios sin avisar: se marca como versión 2
  assert.equal(b.schemaVersion, 2);
  const r = leerBackupTexto(serializarBackup(b), plan);
  assert.ok(r.ok, r.ok ? '' : r.errores.join('\n'));
  assert.deepEqual(r.datos, d);
  assert.deepEqual(r.avisos, []);
});

test('backup: uno viejo sin horarios carga igual que antes', () => {
  const viejo = { app: 'regu', schemaVersion: 1, exportado: '2026-11-23T20:00:00.000Z', datos: datosEjemplo() };
  const r = leerBackupTexto(JSON.stringify(viejo), plan);
  assert.ok(r.ok, r.ok ? '' : r.errores.join('\n'));
  assert.deepEqual(r.datos, datosEjemplo());
  assert.ok(r.datos.materias.every(m => m.cursadas.every(c => !('horarios' in c))));
  assert.equal(crearBackup(datosEjemplo()).schemaVersion, 1);
});

// ---------- Inicio y Planificar ----------

test('Inicio y Planificar avisan cuando dos cursadas vigentes se pisan', () => {
  let d = A.fijarHorarios(datosEjemplo(), 'fisica-2', '2026-2C', [f('mar', '18:00', '20:00')]);
  d = A.fijarHorarios(d, 'diseno-sistemas-informacion', '2026-anual', [f('mar', '19:00', '22:00')]);
  const hoy = '2026-09-15';
  const resumen = evaluar(plan, calendario, d, hoy);
  const v = modeloInicio(resumen, d, plan, new ConsultaCalendario(calendario), hoy);
  assert.equal(v.superposiciones.length, 1);
  assert.match(textoSuperposicion(v.superposiciones[0]!), /se pisan el martes de 19:00 a 20:00\.$/);
  const p = planificar(plan, calendario, d, [], hoy);
  assert.deepEqual(p.superposiciones, v.superposiciones);
  // Sin horarios cargados, ninguno avisa
  const sin = datosEjemplo();
  assert.deepEqual(modeloInicio(evaluar(plan, calendario, sin, hoy), sin, plan, new ConsultaCalendario(calendario), hoy).superposiciones, []);
  assert.deepEqual(planificar(plan, calendario, sin, [], hoy).superposiciones, []);
});
