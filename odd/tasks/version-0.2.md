# Versión 0.2: validar, completar y planificar

Mejoras después de problemas 0.1. Rama `feat/version-0.2`, un commit por tarea; las de riesgo alto van en un commit solo.
Orden: estabilizar (T1-T5) → reglas (T6-T7) → funcionalidad nueva (T8-T9) → lo que hacés vos (T10-T11) → limpieza y cierre (T12-T13).
**Estado: implementada y pusheada en `feat/version-0.2`; falta el PR y el merge (decide el usuario).**

## Specs

Base: el análisis de la sesión (L2), aceptado por el usuario con estas respuestas (L4): alcance «0.2 + .ics y planificador», reglas de 2.º año «Sí, transcribirlas ahora», limpieza «Borrar ramas y licencia MIT».

- S1 (e2e estable): del análisis: «e2e inestable en "Sin conexión" (chequeo de actualización del service worker): conviene aislarlo; si no, se normaliza ignorar fallas.» Hoy falla ≈3 de 10 corridas (problemas 0.1, L17/L20).
- S2 (tests del service worker): «`sw.ts` sin tests automáticos, y es la pieza más delicada (uso sin conexión y avisos).»
- S3 (dos pestañas): «Dos pestañas: gana la última en guardar. Se puede resolver con `BroadcastChannel`/Web Locks.»
- S4 (archivos grandes): «`Materia.tsx` (609 líneas), `backup.ts` (466), `formularios.tsx` (444) son candidatos a partir antes de seguir creciendo.»
- S5 (pendientes visuales): «a 150 % se cortan fichas del mapa e ids en Ajustes; formatos de fecha mezclados; escala tipográfica.»
- S6 (reglas de 1.er año): «Confirmar las reglas de 1.er año con quienes las cursan y pasar a cálculo las 3 que hoy son texto.» Las 3: Algoritmos (puntos), Análisis Matemático I y Álgebra (ponderaciones por resultado de aprendizaje).
- S7 (reglas de 2.º año): «Reglas de 2.º año.» Respuesta del usuario: «Sí, transcribirlas ahora». Quedan «a confirmar» como las de 1.er año.
- S8 (exportar fechas): «Exportar a `.ics` (mesas, inscripciones, cierres) para Google Calendar».
- S9 (planificador): «Planificador de cuatrimestre: elegís qué cursar el próximo y ves qué desbloquea y cuánto te acerca al título intermedio» y «Simulador "qué pasa si" (si apruebo X en diciembre…)».
- S10 (pruebas en celulares reales): «Pruebas reales en celular (vos + 2-3 compañeros)». Sin probar: instalación, sin conexión, avisos con la app cerrada, pellizco del mapa, atajo del ícono, Chrome y Safari.
- S11 (Contanos en Vercel): «Dejar "Contanos" funcionando en Vercel.» No se sabe si la función compila ni si crea el issue.
- S12 (limpieza): «Borrar ramas y licencia MIT»: borrar las ramas locales y remotas ya contenidas en `main`, agregar la licencia MIT y revisar `npm audit`.
- S13 (cierre): documentación (`ESTADO.md`, `README.md`, `docs/prd.md`) y versión `0.2.0`.

## Tasks

- [x] T1 S1 e2e: el servidor ignora los pedidos del navegador para actualizar el service worker; el harness espera a que no haya instalación en curso antes de cortar la red (inline) — descartada: no se reproduce (10/10 y 3/3 e2e verdes sin cambios), sin RED no se toca código
- [x] T2 S2 lógica de `sw.ts` en funciones puras (URL y opciones de la notificación, ventana a enfocar) + tests en Node. Risk: item 5 (sin conexión y avisos): commit solo, verificación independiente (inline) — 314157c
- [x] T3 S3 dos pestañas: aviso entre pestañas con `BroadcastChannel`; la otra recarga los datos o avisa, sin pisar lo guardado. Risk: item 4 (concurrencia): commit solo, verificación independiente (inline) — 2174f49, 0a0968c (arreglo del verificador: salir del modo ejemplo)
- [x] T4 S4 partir `Materia.tsx` (regla de cátedra, seguimiento, pasos, pestañas Correlativas e Historial) y `formularios.tsx`, sin cambiar comportamiento (inline) — 50a901c
- [x] T5 S5 textos a 150 % (fichas del mapa, ids en Ajustes) y un solo formato de fecha por contexto (inline) — 7f05be0
- [x] T6 S6 reglas por puntos y por partes ponderadas en el motor; Algoritmos, Análisis Matemático I y Álgebra pasan a cálculo, siempre «a confirmar» (worker, en paralelo con T8 y T9) — 456cd10 (motor), 44eb80d (interfaz)
- [x] T7 S7 transcribir las 8 reglas de 2.º año desde `planes/descargas/planificaciones/` con fuente, cita y dudas (inline, después de T6) — 72bc0f4
- [x] T8 S8 botón «Agregar a mi calendario» que baja un `.ics` armado desde `construirAgenda` (worker, en paralelo) — fdf1cde
- [x] T9 S9 pantalla «Planificar»: elegís resultados hipotéticos y ves qué se habilita y el avance hacia el título (worker, en paralelo) — ab10851, 933a1a0 (ruta y ayuda)
- [x] T10 S10 lista de pruebas en celular (`docs/pruebas-dispositivo.md`); las hacés vos con compañeros y los hallazgos vuelven como tareas (usuario) — hecha en Android (Moto g56, USB); sin probar avisos con la app cerrada, dos pestañas en el celular e iOS: ver docs/pruebas-dispositivo.md
- [x] T11 S11 Contanos en Vercel: revisar la compilación de la función y mandar un mensaje de prueba (usuario + inline si hay que corregir) — verificado por el usuario en GitHub; 7d92e08 mejora el mensaje de error y el log
- [x] T12 S12 borrar las ramas mergeadas (local y remoto), licencia MIT, `npm audit` (inline) — c16cf31 (licencia); ramas borradas
- [x] T13 S13 docs y versión 0.2.0 (inline) — 439a61c, 1101955

## Cómo se ataca

**Tests, en general.** Para cada cambio de comportamiento, primero un test que falle (RED), después el código (GREEN). Se prueba por la interfaz pública (funciones de `src/vista`, `src/motor`), nunca mirando el almacenamiento por dentro. Cada tarea cierra con `npm run check` y `npm run e2e`. Lo que toca uso sin conexión, avisos o pestañas suma un escenario e2e.

- **T1.** RED: medir el punto de partida (10 corridas de e2e, cuántas fallan en «Sin conexión»). Arreglo: en `herramientas/e2e.mjs:110-115`, no contar como pedido de la app los pedidos con `sec-fetch-dest: serviceworker`/`script` del chequeo de actualización. En `arnes.html:264-279`, `await reg.update()` y esperar a que no haya `installing` antes de cortar la red. GREEN: 10 corridas sin fallas de este tipo. Si queda arrastre entre escenarios, se agrega un reinicio explícito del estado en el escenario siguiente.
- **T2.** Nuevo `src/vista/sw-logica.ts` (puro): `urlDeNotificacion(data, scope)`, `ventanaAEnfocar(clientes, scope)`, `opcionesDeNotificacion(aviso, base)`. Tests de casos borde: sin `data`, otra app en otra ruta, ya hay una ventana abierta. `sw.ts` pasa a usar esas funciones sin cambiar lo que hace. Se verifica en Firefox (e2e) y en Brave por CDP como en problemas 0.1.
- **T3.** RED: test con dos «pestañas» simuladas (dos stores sobre la misma IndexedDB falsa y un `BroadcastChannel` de Node): la B guarda, la A guarda algo viejo y pisa a B. GREEN: A recibe «cambió» y recarga antes de su próxima escritura, o muestra «Hay cambios de otra pestaña, recargá». Escenario e2e con dos iframes.
- **T4.** Refactor puro, sin RED: la red de seguridad son los e2e y tests existentes. Antes y después se comparan capturas de Materia en dos tonos.
- **T5.** Tests de `formato.ts` con la regla de fechas, y se borra el duplicado de `vista/inicio.ts:284`. Regla propuesta: **«12 dic» en listas y tarjetas, «lunes 12 de diciembre» en el título de Inicio, «12/12/2026» solo en formularios y backup**, y año solo si no es el actual. Capturas a 150 % de Plan y Ajustes.
- **T6.** RED en `test/seguimiento*`: casos reales de cada planificación (por ejemplo, Algoritmos con puntos justo en el mínimo y debajo). Tipo nuevo en `tipos.ts` (`puntosMin` y `partes[{peso, min}]`), validación en `validar.ts` y cálculo en `src/vista/seguimiento.ts`. Las reglas existentes no cambian (test de que su veredicto sigue igual). Si una no se puede expresar sin interpretar, sigue como texto (decisión vigente).
- **T7.** Datos, no código. `npm run validar-datos` y un test por materia: la regla carga y da el veredicto esperado con 2-3 juegos de notas sacados del texto de la planificación. Cada duda queda en `verificar`.
- **T8.** RED en `test/ics.test.ts` contra RFC 5545:
  - `CRLF` como fin de línea;
  - líneas plegadas a 75 bytes;
  - escapado de `,;\`;
  - eventos de día completo con `DTEND` exclusivo;
  - `UID` estable desde `clave`;
  - los estimados marcados en el título.
  E2e: el botón genera la descarga. Pendiente: probar la importación en Google Calendar (va a T10).
- **T9.** Módulo puro `src/vista/planificador.ts`: clona los datos, aplica los resultados hipotéticos y evalúa en el inicio del próximo cuatrimestre con el motor (`evaluar`). Devuelve qué se habilita y qué se pierde contra hoy. Tests: aprobar una correlativa habilita la siguiente, regularizar alcanza donde piden regular, y lo hipotético no se guarda nunca. E2e: abrir «Planificar», marcar, ver el cambio y salir sin que cambien tus datos.
- **T10-T11.** No tienen test automático. Se cierran con evidencia tuya: la lista tildada y el issue de prueba creado.

**Implementación.**
- **Inline vs. workers:** las tareas chicas van inline. T6, T8 y T9 son independientes y más pesadas, así que van en paralelo con tres workers, cada uno con sus archivos. La entrada en el menú (`App.tsx`, `Mas.tsx`) se integra inline al final para que no se pisen.
- **Revisión:** T2 y T3 tienen riesgo alto y llevan revisión independiente y la revisión nativa (RDD activo).
- **Commits:** un commit por tarea en `feat/version-0.2`. Push y PR los decidís vos.

## Log

- L1: «Quiero que analices que se puede mejorar de la version actual y como podemos proseguir, o incluso que podriamos agregar ya saliendo del mvp»
- L2: análisis entregado: 0.2 «validar y completar» y después `.ics` + planificador, importar pegando y otras carreras.
- L3: «Arma el plan de mejoras, doc de tareas y como vas a atacar los tests y la implementacion. cuando este todo listo para implementar avisame asi te doy el ok»
- L4: respuestas: alcance «0.2 + .ics y planificador»; reglas de 2.º año «Sí, transcribirlas ahora»; ramas y licencia «Borrar ramas y licencia MIT».
- L5: mapa del código (explorador): el e2e no aísla escenarios y comparte perfil e IndexedDB; `sw.ts` no tiene tests; `persist()` ya existe (`store.ts:115-127`); no hay manejo de varias pestañas además de `onversionchange`; `construirAgenda` (`src/vista/agenda.ts:34-85`) sirve para el `.ics`; `evaluar` es puro, así que el planificador es un clon más una evaluación a fecha futura; las planificaciones de 2.º año ya están en `planes/descargas/planificaciones/` (no hace falta consultar los servidores de la facultad).
- L6: ramas contenidas en `main`: `diseno-calido`, `feat/cambios-0.1`, `feedback`, `fix/problemas-0.1`, `notas-estructura`. Titular para la licencia MIT: «Facundo Gauna» (autor de los commits).
- L7: T1 sin cambios: la falla de «Sin conexión» no se reprodujo. El servidor del e2e ya ignoraba los pedidos con `Service-Worker: script`.
- L8: el e2e se ajustó a la 0.2 (`herramientas/e2e/arnes.html`): fechas cortas, materias sin regla de cátedra para las pruebas de «regla general» (comunicacion-datos), versión con regex y escenarios nuevos de `.ics` y Planificar. Falta el escenario de dos pestañas.
- L9: el verificador independiente (T2, T3) encontró un bloqueante, ya corregido en 0a0968c. Quedan avisos menores en `store.ts`: un mensaje que llega mientras la pestaña carga se descarta; si el guardado falló, el aviso de otra pestaña reemplaza lo no guardado.
- L10: la revisión nativa de 2174f49 y 314157c quedó pendiente (riesgo alto). El candidato completo es demasiado grande para revisarlo junto; conviene commit por commit.
- L11: «Contanos» devolvía 502 por configuración (token y `FEEDBACK_REPO`), no por código; el usuario lo arregló.
- L12: pendientes que pasan a 0.2.1: fechas con formato viejo, aviso de porcentajes en reglas por puntos, «Ver completo» al 150 %, y compartir con Drive y botones de Backup que fallan en el celular. Ver `odd/tasks/version-0.2.1.md` y `odd/tasks/version-0.3.md`.
