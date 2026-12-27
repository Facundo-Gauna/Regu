// Textos de ayuda por pantalla. El tipo obliga a decidir qué pasa con cada ruta nueva.

import type { Ruta } from './rutas.ts';

export interface Ayuda {
  titulo: string;
  pasos: { titulo: string; texto: string }[];
}

export const AYUDAS: Record<Ruta['nombre'], Ayuda | null> = {
  inicio: {
    titulo: 'Cómo usar Inicio',
    pasos: [
      { titulo: 'Mensaje del día', texto: 'Arriba puede aparecer uno (inscripciones, fin de cuatri). Cerralo y no vuelve. Con la app instalada en Chrome, Brave o Edge, en Ajustes → Avisos te llega como notificación.' },
      { titulo: 'Tu cursada', texto: 'Las materias que cursás, con sus notas. «Nota» carga una nueva. Con fecha, un parcial o entrega aparece en «Lo que viene» y al pasar te pide la nota.' },
      { titulo: 'Cuando termina la cursada', texto: 'Aparece «¿Cómo te fue?»: Promocioné, Regularicé, Quedé libre o Todavía no sé (te lo vuelve a ofrecer más chico).' },
      { titulo: 'Para rendir', texto: 'Los próximos turnos de final y las materias que ya podés rendir.' },
      { titulo: 'Tu carrera', texto: 'Al final, cuánto llevás. El detalle está en Progreso (menú Más).' },
    ],
  },
  materias: {
    titulo: 'Cómo usar Materias',
    pasos: [
      { titulo: 'Filtrar', texto: 'Los botones de arriba muestran solo las que cursás, podés cursar o podés rendir. En el celular se deslizan.' },
      { titulo: 'Abrir un año', texto: 'Tocá el año para ver sus materias.' },
      { titulo: 'Entrar a una materia', texto: 'Tocá la materia para cargar notas, cursadas y finales.' },
    ],
  },
  materia: {
    titulo: 'Cómo cargar tus notas',
    pasos: [
      { titulo: 'Las pestañas', texto: 'Estado: qué te falta. Notas: tu cursada. Correlativas: qué necesita y qué desbloquea. Historial: cursadas y finales.' },
      { titulo: 'Cargar una nota', texto: 'Tocá «Cargar nota». Si todavía no te la dieron, dejala vacía; la fecha puede ser más adelante.' },
      { titulo: 'Si tu cátedra pondera', texto: 'En «Personalizar mis notas» armás partes (por ejemplo, RA) y porcentajes. Después tocás la casilla y elegís el número. En «Más opciones» una nota puede ser de aprobado o desaprobado, opcional o con mínimo propio; y una parte puede contar solo las mejores.' },
      { titulo: 'Sistema de notas', texto: 'Con «Empezar de otra forma» elegís uno común, uno tuyo o el de otra materia, y lo ves antes de guardar. Cómo se aprueba se cambia con «Ajustar». «Compartir cómo se califica» manda un enlace sin tus notas; si te pasan uno, abrilo o pegalo ahí.' },
      { titulo: 'Cuando sepas el resultado', texto: 'Tocá «Regularicé», «Promocioné» (aprobás sin final), «Quedé libre» o «Todavía no sé».' },
    ],
  },
  plan: {
    titulo: 'Cómo usar el Plan',
    pasos: [
      { titulo: 'Ver correlativas', texto: 'Tocá una materia: las líneas llenas son lo que necesita y las punteadas lo que desbloquea.' },
      { titulo: 'Regular o aprobada', texto: 'Cada correlativa dice si te la piden regular o aprobada (por promoción o final, es lo mismo). Las líneas verdes piden aprobada.' },
      { titulo: 'Cargar lo que ya hiciste', texto: 'Con la materia elegida, tocá «Editar estado» y elegí: cursando, regular, libre o aprobada.' },
      { titulo: 'Ver el mapa entero', texto: 'Tocá «Ver completo», usá − y +, o pellizcá con dos dedos. Deslizá para moverte por los años.' },
    ],
  },
  finales: {
    titulo: 'Cómo usar Finales',
    pasos: [
      { titulo: 'El calendario', texto: 'Los días azules son de examen y los recuadrados, de inscripción. Tocá un día para ver qué pasa y qué podés rendir.' },
      { titulo: 'Inscripción', texto: 'Se hace en autogestión, hasta 48 h hábiles antes del examen.' },
      { titulo: 'Podés rendir', texto: 'Son tus materias regulares con las correlativas listas.' },
      { titulo: 'Después del examen', texto: 'Tocá «Cargar resultado»: aprobado, aplazo o ausente.' },
    ],
  },
  cargar: {
    titulo: 'Cómo cargar rápido',
    pasos: [
      { titulo: 'Elegí la materia', texto: 'Solo aparecen las que estás cursando.' },
      { titulo: 'Tocá la casilla', texto: 'Elegí un número de 1 a 10, o escribí un decimal; en una de aprobado o desaprobado, el resultado. Con «Nueva nota» agregás una.' },
      { titulo: 'Dejalo a mano', texto: 'Con «Fijar en Inicio» queda como acceso. En Android también puede aparecer «Cargar nota» al mantener apretado el ícono de la app.' },
    ],
  },
  progreso: {
    titulo: 'Cómo leer Progreso',
    pasos: [
      { titulo: 'Promedios', texto: 'Se calculan con las materias aprobadas que tienen nota, con y sin aplazos.' },
      { titulo: 'Títulos', texto: 'Con «Ver qué falta» ves las materias pendientes de cada uno.' },
      { titulo: 'Electivas', texto: 'En «Elegir electivas y cargar horas» sumás las tuyas y sus horas.' },
    ],
  },
  planificar: {
    titulo: 'Cómo usar Planificar',
    pasos: [
      { titulo: 'Probá un resultado', texto: 'Elegí una materia y tocá Regular, Promoción o Final para ver qué pasaría.' },
      { titulo: 'Mirá qué cambia', texto: 'Aparecen las materias que se te habilitan y el avance hacia el título.' },
      { titulo: 'No guarda nada', texto: 'Es una simulación: tus datos no cambian. Con «Empezar de nuevo» limpiás todo.' },
    ],
  },
  calendario: null,
  ajustes: null,
  usar: null,
  mas: null,
  contanos: null,
};
