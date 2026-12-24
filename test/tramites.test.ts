import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AVISO_TRAMITES, DONDE_BAJARLOS, GRUPOS_TRAMITES, MAIL_CAMBIO_PLAN } from '../src/vista/tramites.ts';

const TRAMITES = GRUPOS_TRAMITES.flatMap(g => g.tramites);
const TODO = JSON.stringify([DONDE_BAJARLOS, AVISO_TRAMITES, GRUPOS_TRAMITES]);

test('cada grupo de trámites tiene título y al menos un formulario completo', () => {
  assert.equal(GRUPOS_TRAMITES.length, 7);
  for (const g of GRUPOS_TRAMITES) {
    assert.ok(g.titulo && g.tramites.length > 0, g.titulo);
    for (const t of g.tramites) assert.ok(t.formulario && t.cuando && t.tene.length > 0, t.archivo);
  }
});

test('están los 13 formularios, una vez cada uno', () => {
  assert.deepEqual(TRAMITES.map(t => t.archivo).sort(), [
    '01-Solicitud_Mesa_de_Examen_Especial', '02-Solicitud_Inclusion_Mesa_de_Examen_Especial',
    '04-Solicitud_de_Equivalencias', '05-Solicitud_Ampliacion_de_Equivalencias', '06-Reincorporacion_por_Faltas',
    '07-Solicitud_de_Ingreso_a_Nueva_Especialidad', '08-Solicitud_de_PASE',
    'Solicitud_Cambio_Plan_ELEC', 'Solicitud_Cambio_Plan_MEC', 'Solicitud_Cambio_Plan_QCA', 'Solicitud_Cambio_Plan_SIST',
    'Solicitud_Cursado_Condicional', 'Solicitud_Restit_Alumno_Regular',
  ]);
});

test('sin nombres de autoridades, sin direcciones web y con un solo mail', () => {
  assert.doesNotMatch(TODO, /salv[aá]tico|\bcena\b|\bfranco\b|\bnorberto\b|\bgaspar\b/i);
  assert.doesNotMatch(TODO, /https?:|www\./i);
  assert.equal(MAIL_CAMBIO_PLAN, 'diracademica@frvm.utn.edu.ar');
  assert.deepEqual([...new Set(TODO.match(/[\w.]+@[\w.]+\w/g))], [MAIL_CAMBIO_PLAN]);
});

test('dice dónde bajarlos, que se confirme y el límite de la restitución', () => {
  assert.match(DONDE_BAJARLOS, /autogestión → Formularios Varios/);
  assert.match(AVISO_TRAMITES, /confirmá en la facultad antes de presentar/i);
  assert.match(TODO, /al solo efecto de resolver cuestiones de carácter socioeconómico/);
  assert.match(TODO, /cualquier época del año/);
  assert.match(TODO, /última semana completa del mes/);
  for (const t of TRAMITES.filter(t => t.archivo.includes('Cambio_Plan'))) assert.equal(t.mail, MAIL_CAMBIO_PLAN, t.archivo);
});
