// El recorrido corto de la primera vez. Pocas palabras: el resto de la ayuda aparece solo si se pide (botón «?»).

export const PASOS_TUTORIAL: { titulo: string; texto: string }[] = [
  { titulo: 'Lo de ahora, primero', texto: 'Inicio muestra lo que estás cursando con tus notas y los finales que podés rendir.' },
  { titulo: 'Marcá cómo estás', texto: 'En Plan, tocá una materia y elegí: Cursando, Regular, Libre o Aprobada.' },
  { titulo: 'Tus notas', texto: 'Elegí un sistema de notas (por ejemplo, 2 parciales) y completá cada nota cuando te la den.' },
  { titulo: 'Finales en el calendario', texto: 'En Finales ves los días de examen marcados. Tocá un día para ver qué podés rendir.' },
  { titulo: '¿Dudas? Tocá «?»', texto: 'Cada pantalla tiene su ayuda arriba a la derecha. Este recorrido está en Más.' },
];
