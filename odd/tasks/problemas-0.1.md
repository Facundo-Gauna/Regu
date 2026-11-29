# Problemas 0.1 — arreglos sin cambiar de versión

Problemas listados en `cambios/problemas_0.1.md`. Rama `fix/problemas-0.1`, un commit por bloque.
Orden acordado: errores (1, 7+2, 3) → calendario (6) y recorrido (5) → diseño (4) → compartir (8) y notificaciones (9).

## Specs

- S1 (año 2026): "Cuando edito estado de una materia no me deja poner 2026 como fecha en año, porque esta mal o bien??."
- S2 (fechas coherentes): "El sistema no valida las fechas de las que se indican , por ejemplo puedo poner que promocione analisis matematico 1 en 2025 y luego que promocione analisis 2 en 2023, como que no tiene sentido y esto pasa para todas las materias. Esto incluye evaluar si la materia esta regularizada o no, es decir algunas materias no necesitan estar aprobadas para cursarlas como ya lo manejas, pero este sistema lo debe manejar."
- S3 (contraste por tono): "Quiero que veas que hay varios cuadros o textos que en algunos fondos no se notan, con fondo me refiero a los tonos que tiene el sistema. Debes hacer que estos se vean independientemente del tono. Gestiona la implementacion."
- S4 (estética): "Me gustaria que el panel de inicio tenga textos mas esteticos asi como haya mas estilo en toda la app, utiliza skills de diseño y demas para poder llevar mejor esto. Asi como skills de organizacion de frontend."
- S5 (recorrido): "El modo de como se usa Regu deberia de ser mas interactivo, que no te obligue a hacer nada por ejemplo anotarte a una materia ni nada, pero que te haga un recorrido al menos, ahora son cuadros con texto que dicen y en definitiva no se termina de entender el sistema entero."
- S6 (calendario): "El calendario esta bien pero podria ser mas claro para comprender y ademas en la parte de calendario academico no utilizas calendarios, me gustaria que alli pongas las dos formas tanto la que esta como una forma mas visual de verlo."
- S7 (correlativas al cargar estado): "El sistema como dije antes habilita anotarse como aprobado o cursando o libre o cursado, es decir cualquier estado a materias que no cumplen con las correlativas." Decisión (L2): bloqueo con aviso, dejando guardar igual.
- S8 (guardar datos): "Analiza la posibilidad de integrar en el sistema una forma de almacenar la data.json en el drive del usuario [...] el nombre del archivo debe ser indicativo y largo para evitar perdidas de datos." Decisión (L2): "alcanza por ahora mejorar el boton de compartir".
- S9 (notificaciones): "Analiza tambien la idea implementar notifiaciones preguntando como va la cursada o el fin del año en todo caso, o mas mensajes para recordarle a usuario de usar el sistema. Estos mensajes como notificaciones me gustarian que fueran con estilos segun el tono que tenga el usuario y ademas con un tono amigable inclusive gracioso. Ten en cuenta la ubicacion de la universidad para el tono del lenguaje."

## Tasks

- [x] T1 S1 el año tipeado no se pisa con el sugerido (inline) — a7bcfde
- [x] T2 S2 S7 validarCoherencia: correlativas a la fecha + orden de fechas, aviso con «guardar igual» (inline) — 754ff53
- [x] T3 S3 contraste en los 7 tonos + test AA (inline) — b374d9e
- [x] T4 S6 calendario académico Lista / Calendario (inline) — f8a0ceb
- [x] T5 S5 recorrido interactivo sobre la app (inline) — bf82b43
- [x] T6 S4 propuestas de diseño → elección del usuario → aplicar (inline) — 6c60391
- [x] T7 S8 compartir mejorado + nombre de archivo largo (inline) — 4c0926f
- [x] T8 S9 mensajes en la app según calendario, con tono y estilo (inline) — a1dcfbf
- [ ] T9 e2e: falla intermitente de «Sin conexión» y su arrastre (inline)
- [ ] T10 verificación visual: todas las pantallas en los 7 tonos a 320 px, y arreglos (worker)
- [x] T11 campos de preferencias de mensajes junto a las demás preferencias en `almacen.ts` (inline) — 3ac4336
- [ ] T12 notificaciones con la app cerrada: opciones gratis y decisión del usuario (inline)

## Log

- L1: «Quiero que analices los problemas dentro de la carpeta cambios, estos son problemas o cosas a mejorar sin aun cambiar de version del proyecto. Analizalo y dime de forma concisa que cambios harias.»
- L2: «Me sirve el orden, en las correlativas que el bloqueo sea con aviso y luego alcanza por ahora mejorar el boton de compartir.»
- L3: causa de S1: `src/app/formularios.tsx:56` reemplaza el año tipeado igual a `resumen.ciclo` por `periodoSugerido` (ciclo+1 si el período ya cerró; hoy 2026-11-29).
- L4: T1+T2 verificados: `npm run check` (197 tests) y `npm run e2e` (45 de 45).
- L5: T3 verificado: test de contraste en 7 tonos, `npm run check` (204) y e2e 45 de 45 (dos corridas previas con fallas por tiempo agotado en pasos ajenos, que no se repitieron).
- L6: T4 verificado: `npm run check` (205) y e2e 46 de 46. El e2e tiene fallas intermitentes por tiempo agotado (service worker, recarga) que no se repiten al correrlo de nuevo.
- L7: diseño de T5 (decisión técnica del orquestador): reemplazar la hoja de texto de `src/app/tutorial.tsx` por un recorrido sobre la app real. Cada paso (`src/vista/tutorial.ts`) tiene `ruta` (hash), `selector` de un elemento que existe aun sin datos, `titulo` y `texto` de una línea. El recorrido navega a la ruta, espera el elemento (con tope; si no aparece, muestra la tarjeta sin resaltar), lo lleva a la vista y lo resalta con un recorte (spotlight) más una tarjeta flotante con «Anterior», «Siguiente»/«Listo» y «Saltear». No obliga a hacer nada: no hay que tocar el elemento para avanzar. Pasos: Inicio (lo de ahora), Plan (tocá una materia para marcar cómo estás; mapa), una materia (pestañas Resumen/Notas/Correlativas/Historial), Finales (grilla de turnos), Calendario (Lista/Calendario), botón «?» de ayuda. Se abre la primera vez (`prefs.tutorialVisto`) y desde Más; al terminar o saltear vuelve a Inicio. Accesible: foco en la tarjeta, Escape = saltear, `aria-live`. Se ve bien en los 7 tonos y a 320 px.
- L8: diseño de T7 (decisión técnica del orquestador, sin Google ni servidor): nombre de archivo indicativo y largo, igual para descargar y compartir: `regu-respaldo_<planId>_ingreso-<anioIngreso>_<YYYY-MM-DD>_<HHmm>.json` (función pura testeada). «Compartir» manda el archivo con Web Share (`navigator.canShare({ files })`) para que la persona elija Drive, WhatsApp o mail; sin soporte, cae a descargar con un aviso claro. Una línea de ayuda en Ajustes: «Guardalo en tu Drive o mandátelo por WhatsApp: si cambiás de celu, lo cargás desde la bienvenida». Al guardar o compartir se registra la fecha del último respaldo como ya se hace hoy.
- L9: T5 (worker) y T7 verificados: `npm run check` (209) y e2e 46 de 46 (una corrida previa 39/46 con falla intermitente de «Sin conexión» y arrastre; no se repitió). T5 sin verificación visual en 7 tonos a 320 px.
- L10: diseño de T6 (decisión técnica del orquestador): primero propuestas, sin tocar `src/`. Tres direcciones visuales en `design/regu-estilo/` (HTML estático que use la paleta, los tonos y la tipografía Montserrat de `DESIGN.md` y `src/app/estilos.css`), cada una mostrando Inicio a 390 px y una muestra de tarjeta, lista y encabezado, en un tono claro y uno oscuro. Foco del pedido: textos de Inicio más estéticos (jerarquía, titulares con carácter, cifras grandes) y más estilo en toda la app sin perder la regla de contraste ni el tono «cálido y sereno». El usuario elige una dirección; recién después se aplica a la app.
- L11: diseño de T8 (decisión técnica del orquestador; notificaciones del sistema y push quedan fuera porque requieren servidor): mensajes dentro de la app, uno por vez, arriba en Inicio, con los colores del tono elegido (solo variables existentes) y botón para descartarlos (se recuerdan por id en las preferencias). Se disparan por momentos del calendario y de uso: arranque y fin de cuatrimestre («¿cómo va la cursada?»), inscripción a finales abierta, inscripción a cursado abierta, fin de año (balance), y volver tras 14 días o más sin abrir la app. Tono amigable y gracioso, con voseo y expresiones de Córdoba (la FRVM está en Villa María), sin groserías. La región sale de la facultad del plan (`plan.institucion.facultad`) mediante una función pura con un valor por defecto rioplatense neutro. Lógica pura en `src/vista/mensajes.ts` con tests de cada disparador y de que un mensaje descartado no vuelve.
- L12: T8 (worker) verificado: `npm run check` (220) y e2e 47 de 47. Decisiones: campos nuevos de prefs (descartados, última visita) en `store.ts` extendiendo el tipo de `almacen.ts`; la visita se registra en App y una recarga el mismo día no repite «volviste». Sin verificación visual en 7 tonos a 320 px.
- L13: T6 propuestas listas en `design/regu-estilo/` (01-cuaderno.html, 02-marcador.html, 03-sobremesa.html, README.md). Falta la elección del usuario.
- L14: el usuario eligió «03 · Sobremesa» (`design/regu-estilo/03-sobremesa.html`). Serif elegida: Fraunces variable (OFL), incluida en `src/app/fuentes/` (normal e itálica, latin, wght) desde `@fontsource-variable/fraunces` 5.3.0, sin agregar dependencias. DESIGN.md se actualiza: se permite una segunda familia (Fraunces) solo para titulares, fecha, frases de Inicio y cifras.
- L15: handoff del canvas «Implement design/regu-estilo/03-sobremesa.html» recibido; es la misma implementación de T6 que ya está en curso (worker mx28fpbb-5-jmc5), no se lanza otra.
- L16: T6 (worker) verificado: `npm run check` (228) y e2e 47 de 47. Captura revisada de Inicio en Atardecer a 390 px. Se quitó también la franja lateral de `.mensaje` (T8). Diferencias con la propuesta: sin insignias que prometan resultado, títulos de sección sin subtítulo y en peso 500.
- L17: pendiente aparte (fuera de este pedido): el e2e falla de forma intermitente (≈3 de 10 corridas) en «Sin conexión» (`/workbox-*.js` pedido al servidor offline) y arrastra a las pruebas siguientes; no se reprodujo al repetir. Conviene aislar ese escenario.
- L18: «Quiero que termines de verificar lo que no esta verificado y lo que quedo pendiente, si necesitas verlo puedes utilizar brave con la extension de claude.» (la extensión de Claude para Brave no está disponible como herramienta en esta sesión; se usan capturas de Brave/Firefox headless).
- L19: decisión del usuario para T12: «Locales sin servidor (Brave/Chrome)»: interruptor «Avisarme» en Ajustes que pide permiso; Periodic Background Sync del service worker con la app instalada en Chromium; el mensaje se calcula con los datos del dispositivo y nada sale del celu. Riesgo: ítem 5 (cambia el service worker que sostiene el uso sin conexión): commit propio, verificación independiente y revisión.
