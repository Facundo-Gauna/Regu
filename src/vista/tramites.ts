// Guía corta de trámites: solo lo que dicen los formularios de autogestión → Formularios Varios.
// `archivo` es el nombre del PDF de origen (no se muestra ni se publica). Sin nombres de autoridades.

export interface Tramite {
  archivo: string;
  /** El nombre tal como aparece en el formulario. */
  formulario: string;
  cuando: string;
  /** A quién va dirigido, solo si el formulario lo dice. */
  para?: string;
  /** Datos que pide el formulario. */
  tene: string[];
  requisitos?: string[];
  aclaracion?: string;
  /** Dónde mandarlo, si el formulario lo dice. */
  mail?: string;
}

export interface GrupoTramites {
  titulo: string;
  tramites: Tramite[];
}

export const DONDE_BAJARLOS = 'Los formularios se bajan de autogestión → Formularios Varios.';
export const AVISO_TRAMITES = 'Algunos formularios son viejos: confirmá en la facultad antes de presentarlos.';
export const MAIL_CAMBIO_PLAN = 'diracademica@frvm.utn.edu.ar';

const DATOS_MESA = ['Carrera, cátedra, año y docente titular', 'Mes de la mesa y ciclo lectivo', 'Legajo, DNI, teléfonos, e-mail y año de ingreso'];
const MESA_ESPECIAL = 'La mesa especial se toma en la última semana completa del mes y sin feriados, en el día y horario que fije el Departamento. Al firmar aceptás el Reglamento de Estudio, inciso 6.2.';
const DATOS_EQUIVALENCIAS = [
  'Las materias que pedís, con su nivel, y las que aprobaste que equivalen',
  'La documentación certificada, para adjuntar',
  'DNI, teléfonos y e-mail',
  'Institución de la que venís, legajo, carrera y su duración',
];

function cambioDePlan(archivo: string, carrera: string, desde: string, transicion: string): Tramite {
  return {
    archivo,
    formulario: `Solicitud de cambio de plan — Ingeniería ${carrera}`,
    cuando: `Para pasar del ${desde} al Plan 2023.`,
    para: 'Secretario Académico',
    tene: ['Apellido y nombre, legajo y DNI', 'Carrera, mail y año de ingreso'],
    aclaracion: `Al firmar aceptás el plan de transición (${transicion}).`,
    mail: MAIL_CAMBIO_PLAN,
  };
}

export const GRUPOS_TRAMITES: GrupoTramites[] = [
  {
    titulo: 'Quiero rendir fuera de las mesas comunes',
    tramites: [
      {
        archivo: '01-Solicitud_Mesa_de_Examen_Especial',
        formulario: 'Solicitud Mesa de Examen Especial',
        cuando: 'Para pedir que se cree una mesa especial.',
        tene: DATOS_MESA,
        aclaracion: MESA_ESPECIAL,
      },
      {
        archivo: '02-Solicitud_Inclusion_Mesa_de_Examen_Especial',
        formulario: 'Solicitud de Inclusión Mesa de examen especial',
        cuando: 'Para pedir que te incluyan en una mesa especial.',
        tene: DATOS_MESA,
        aclaracion: MESA_ESPECIAL,
      },
    ],
  },
  {
    titulo: 'Quiero cambiar de plan',
    tramites: [
      cambioDePlan('Solicitud_Cambio_Plan_ELEC', 'Electrónica', 'Plan 95 (Ord. 1077)', 'Resolución CD 572/22 y Ord. 1849 y 1850'),
      cambioDePlan('Solicitud_Cambio_Plan_MEC', 'Mecánica', 'Plan 94 adecuado (Ord. 1027)', 'Resolución CD 573/22 y Ord. 1901 y 1902'),
      cambioDePlan('Solicitud_Cambio_Plan_QCA', 'Química', 'Plan 95 (Ord. 1028)', 'Resolución CD 574/22 y Ord. 1875 y 1876'),
      cambioDePlan('Solicitud_Cambio_Plan_SIST', 'en Sistemas de Información', 'Plan 2008 (Ord. 1150)', 'Resolución CD 575/22 y Ord. 1877 y 1878'),
    ],
  },
  {
    titulo: 'Vengo de otra carrera o facultad',
    tramites: [
      {
        archivo: '04-Solicitud_de_Equivalencias',
        formulario: 'Solicitud de Equivalencias',
        cuando: 'Para que analicen materias que ya aprobaste y te den equivalencias.',
        para: 'Secretaría Académica',
        tene: DATOS_EQUIVALENCIAS,
      },
      {
        archivo: '05-Solicitud_Ampliacion_de_Equivalencias',
        formulario: 'Solicitud Ampliación de Equivalencias',
        cuando: 'Para pedir una ampliación de equivalencias.',
        para: 'Secretaría Académica',
        tene: DATOS_EQUIVALENCIAS,
      },
      {
        archivo: '07-Solicitud_de_Ingreso_a_Nueva_Especialidad',
        formulario: 'Solicitud Ingreso a Nueva Especialidad',
        cuando: 'Para inscribirte en otra especialidad y que te den las equivalencias que correspondan por lo aprobado con tu legajo de esta Facultad Regional.',
        para: 'Secretaría Académica',
        tene: ['La especialidad a la que querés entrar y en cuál aprobaste las materias', 'Legajo, DNI, teléfono, celular y e-mail'],
        requisitos: ['Solicitud Ingreso a Nueva Especialidad', 'Fotocopia del Certificado Analítico Secundario', 'Ficha de Inscripción a la carrera'],
      },
    ],
  },
  {
    titulo: 'Me quiero ir a otra regional',
    tramites: [{
      archivo: '08-Solicitud_de_PASE',
      formulario: 'Solicitud de Pase',
      cuando: 'Para seguir tus estudios en otra Facultad Regional.',
      para: 'Decano de la UTN Facultad Regional Villa María',
      tene: ['DNI, legajo y especialidad que cursás', 'Regional y especialidad en la que querés seguir', 'Domicilio, localidad, provincia, teléfono y mail'],
      aclaracion: 'Se puede presentar en cualquier época del año.',
    }],
  },
  {
    titulo: 'Quedé libre por faltas',
    tramites: [{
      archivo: '06-Reincorporacion_por_Faltas',
      formulario: 'Reincorporación por faltas',
      cuando: 'Para pedir la reincorporación cuando quedaste libre por pasar el máximo de faltas permitidas.',
      para: 'Secretaría Académica',
      tene: ['Las materias, con su nivel', 'DNI, teléfonos, e-mail, legajo y carrera'],
    }],
  },
  {
    titulo: 'Necesito recursar una materia de forma condicional',
    tramites: [{
      archivo: 'Solicitud_Cursado_Condicional',
      formulario: 'Solicitud Recursado Asignatura/s',
      cuando: 'Para pedir autorización para recursar condicional una o más materias.',
      para: 'Director/a del Departamento',
      tene: ['Las materias, a qué carrera pertenecen y el día y la hora en que se cursan', 'El motivo del pedido', 'Legajo, DNI, carrera, mail y año de ingreso'],
      aclaracion: 'El archivo se llama «Cursado Condicional», pero el título del formulario habla de recursado.',
    }],
  },
  {
    titulo: 'Perdí la regularidad',
    tramites: [{
      archivo: 'Solicitud_Restit_Alumno_Regular',
      formulario: 'Solicitud Restitución Alumno REGULAR',
      cuando: 'Para pedir que te restituyan la condición de estudiante regular, al solo efecto de resolver cuestiones de carácter socioeconómico.',
      para: 'Consejo Directivo',
      tene: ['Una explicación de tu situación', 'Legajo, DNI, carrera, mail y año de ingreso'],
    }],
  },
];
