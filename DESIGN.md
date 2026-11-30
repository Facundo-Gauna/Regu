# Design

Regu es una herramienta personal que se usa de a ratos en el celular. El tono es **cálido y sereno** (app propia, no sistema institucional), con la identidad ámbar y negro inspirada en la FRVM. Los valores exactos viven en `src/app/estilos.css`; si difieren de este texto, manda el código.

## Color

- Ámbar `#F5A800`: solo marca y acción principal (y la pestaña activa, que se marca con relleno ámbar y texto en 800 para que se note sin color).
- Negro `#1A1A1A`: encabezado, navegación y portada, en los dos temas.
- Neutros tibios para fondo, superficie, texto y bordes, con valores propios en claro y oscuro (el oscuro está repetido en dos bloques: tema elegido y preferencia del sistema).
- Estados: verde aprobada, celeste regular, violeta cursando, azul habilitada, gris bloqueada, rojo recursar. Siempre con ícono y texto, nunca solo color.
- Contraste: texto ≥ 4,5:1 y bordes de control ≥ 3:1.

## Temas

A pedido del usuario hay cuatro además de claro y oscuro: **UTN** (crema con encabezado amarillo), **Atardecer** (claro, vino y coral), **Violeta** y **Océano** (oscuros). Cada uno cambia los neutros y el «cromo» (encabezado, navegación, portada y marcador) mediante las fichas `--cromo-*` y `--accion`; los colores de estado se comparten entre los claros y entre los oscuros. En los temas de color, la regla del ámbar vale para su color de acento. «Automático» es el único que sigue al sistema.

## Tipografía

Dirección «Sobremesa»: la app se lee como una conversación. Dos familias, las dos incluidas en la app (funcionan sin conexión, licencia OFL):

- **Montserrat** para todo lo demás: textos, listas, insignias, botones y controles (incluidas las notas que se tocan, como el teclado o los recuadros de nota).
- **Fraunces** (variable, `--fuente-serif`) solo para titulares (títulos de página y de sección, nombre de la materia, título de las hojas), la fecha de Inicio (en cursiva), la frase de «Lo próximo» y las cifras grandes (notas, cifras, marcador, el anillo de «Tu carrera»). No se usa en ningún otro lugar.

Títulos de sección en minúscula con inicial mayúscula, en Fraunces peso 500.

Texto agrandado (150 %, 320 px): las palabras no se parten. El nombre de la materia y el título de las hojas topean su tamaño al ancho para que la palabra más larga del plan entre entera (siguen más grandes que el texto); sin guiones automáticos, y partir una palabra queda como último recurso. En el encabezado el título va entero o no va (nunca una letra suelta con «…»), las marcas «Fecha simulada» y «Ejemplo» se apilan antes de empujar el logo o el «?», y las etiquetas de la barra crecen con el texto hasta el ancho de su columna (más no entra: «Materias» es una sola palabra). En la frase de «Lo próximo» la cifra que importa va en negrita con el color de enlace del tono, sin subrayado; la frase se arma con los datos y se lee bien con 0, 1 o muchas, y con la carrera terminada.

## Forma y espacio

- Radio grande (`--radio`, 18px) en tarjetas; `--radio-chico` (12px) en controles; 24px en portadas.
- Más aire entre secciones que dentro de una fila.
- Sin franjas de color a un lado ni barras ámbar en títulos. Sin tarjetas dentro de tarjetas.
- En Inicio, «Tu cursada» es una sola superficie con una fila por materia (sin la franja lateral que tenía antes) y cada fila cierra con una insignia (ícono y texto) que describe las notas cargadas, sin prometer un resultado.
- «Tu carrera» es un anillo con la cifra adentro; es una barra de progreso accesible (con sus valores) y el número también va en texto.

## Estado en pantalla

- En listas la insignia lleva el estado y la fila queda neutra.
- El color de fondo se reserva para donde el color es el contenido: mapa del plan, notas y encabezado de materia.

## Notas

- El número que importa va en un «marcador» negro (igual en los dos temas) con una regla de 0 a 10 y marcas en las notas pedidas. La regla es un apoyo: los valores siempre van en texto.
- «Cómo se aprueba» es un bloque propio, con cada valor grande, qué se pide (cada nota, promedio o ambas) y un botón «Ajustar»; el origen se dice y, si no está confirmado, se explica a un toque.
- Las notas se cambian con botones grandes (teclado de 1 a 10, o contador − / +).

Si no se sabe cómo se aprueba una materia, no se calcula: se pregunta, en una tarjeta y al empezar a cursarla.

## Ayuda

Un «?» en el encabezado (y «Ayuda» en la barra de escritorio) abre 3 a 5 pasos de esa pantalla, con los nombres exactos de los botones. Los textos están en `src/vista/ayuda.ts`.

## Detalles

- Una materia aprobada lleva un sello en su encabezado. Es el único adorno.
- La incertidumbre se muestra como «Sin confirmar ⓘ», con la explicación a un toque.

## Movimiento

Pendiente (paso de animaciones). Todo movimiento respeta «reducir movimiento».
