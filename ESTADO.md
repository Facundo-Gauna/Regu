# Estado del proyecto

> Foto del **1/12/2026**, para retomar en otra sesión sin releer nada. Si algo de acá contradice al código, manda el código.

## En una línea

Regu es una PWA personal, local y sin cuentas que le dice a un estudiante de Ingeniería en Sistemas de Información de la UTN FRVM qué puede cursar, qué puede rendir y cómo viene en cada materia. Producción: https://regu-utn-frvm.vercel.app/ (rama `main`).

## Dónde estamos

- **`main`** tiene el MVP, la 0.1 y los arreglos «problemas 0.1» (PR #1, mergeado).
- **`feat/version-0.2`** está pusheada, **sin pull request ni merge todavía**. Tiene toda la 0.2 más el arreglo de «Contanos». `npm run check` pasa con 318 tests y `npm run e2e` con 50 de 50.
- **Revisión nativa pendiente (riesgo alto) de la 0.2:** el commit de las dos pestañas (`2174f49`) y el del service worker (`314157c`). Un revisor independiente ya los verificó, con un hallazgo corregido. Los planes `0.2.1` y `0.3` son solo documentos.
- **Revisión nativa de la 0.2: aprobada** (commits `2174f49` y `314157c`, lentes de resiliencia y confiabilidad). Quedan 3 hallazgos sin bloquear, para más adelante: un aviso de otra pestaña que llega mientras la app todavía está cargando se pierde (`store.ts:166`), el segundo test de dos pestañas depende del orden (`persistencia.test.ts:264`) y el error al releer desde otra pestaña no se registra (`store.ts:177`).
- **`fix/version-0.2.1`** está hecha encima de `feat/version-0.2` (4 commits de código y 1 de datos): el compartir con Drive funciona (Chrome en Android bloqueaba `.json`; ahora se comparte un `.txt` y si falla se avisa), los botones de Backup van apilados, las fechas restantes pasan a «12 dic», el aviso de porcentajes de las reglas por puntos ya no sale mientras faltan notas y «Ver completo» no parte palabras. `npm run check` pasa con 321 tests y `npm run e2e` con 50 de 50.
- **Siguiente paso:** abrir el PR de `feat/version-0.2` y mergear (no hay `gh` en esta máquina: se hace en GitHub), después el PR de `fix/version-0.2.1`. Con eso, decidir lo abierto de la 0.3.

## Qué hay hecho

| Área | Qué hay |
|---|---|
| Motor | El estado de cada materia se **calcula** (nunca se guarda) desde plan, calendario, hechos cargados y fecha: disponibilidad para cursar y rendir (Ord. 1549), estudiante regular, electivas, títulos |
| Datos de referencia | Plan ISI 2023 y calendario 2026/27 transcriptos a mano en `datos/`, con validador |
| Reglas de cátedra | 16 materias (1.er y 2.º año) de las planificaciones 2026, todas «a confirmar». 14 se calculan (por notas, por puntos o por partes ponderadas); Análisis Matemático I y II quedan como texto |
| Pantallas | Inicio (cursada y notas primero), Materias, Materia en pestañas, Plan (mapa con zoom 40–160 % y «Ver completo»), Finales en calendario, Calendario (lista o mes), Progreso, **Planificar** (qué pasa si, sin guardar nada), Cargar, Contanos, Ajustes |
| Notas | Evaluaciones, estructura por partes con ponderaciones, sistemas de notas reutilizables, «Cómo se aprueba» por cursada |
| Persistencia | IndexedDB local; backup que se exporta e importa y se comparte con nombre largo; **varias pestañas abiertas se avisan** por BroadcastChannel y no se pisan |
| PWA | Instalable, abre sin conexión, avisos con la app cerrada (Periodic Background Sync, solo Chromium con la app instalada), «Agregar a mi calendario» (`.ics`) |
| Contanos | Manda un mensaje que crea un issue en el repo privado `Regu-feedback` (función `api/feedback.ts`). **Verificado en producción.** Si el servidor falla, ya no dice «revisá tu conexión» y el log de la función trae el código y el motivo de GitHub |
| Estilo | Fraunces para titulares, 7 tonos con contraste AA, textos que no se cortan con zoom al 150 % |
| Licencia | MIT |

## Verificación

- **Automática:** `npm run check` (tipos + validación de datos + tests + compilación) y `npm run e2e` (Firefox real). La falla intermitente de «Sin conexión» no se pudo reproducir: 10 corridas dieron 10 verdes antes de tocar nada y 3 más después.
- **Celular real (Moto g56 5G, Chrome, por USB, versión 0.2.0):**
  - instalable y service worker activo;
  - abre sin conexión;
  - pellizco del mapa con topes;
  - Planificar;
  - `.ics` válido;
  - sin desborde con zoom al 150 % y 200 %;
  - Contanos.
- **Sin probar:**
  - avisos con la app cerrada (el permiso de notificaciones de `localhost` no se pudo otorgar);
  - la escala de fuente del sistema en Chrome, que no agranda texto en px;
  - dos pestañas en el celular;
  - Safari e iOS (sin dispositivo);
  - importar el `.ics` en Google Calendar.
- Detalle y lista para repetir: [`docs/pruebas-dispositivo.md`](docs/pruebas-dispositivo.md).

## Qué falta

**Próximas versiones** (planes con tareas, tests y riesgos):
- **`odd/tasks/version-0.2.1.md`:** compartir el backup con Drive **falla en el celular** y los botones de Backup se ven mal. Se reproduce por USB primero. Sospechas: el tipo de archivo `application/json` y el `catch` vacío de `compartir()` en `Ajustes.tsx`, que oculta cualquier error. Más los pendientes visibles de la 0.2: fechas con formato viejo, el aviso de porcentajes en las reglas por puntos y palabras cortadas en «Ver completo».
- **`odd/tasks/version-0.3.md`:**
  - reglas de 3.er año;
  - horarios con superposición;
  - importar pegando de autogestión (**necesita capturas** con datos tapados);
  - «Conectar Google Drive» (necesita un proyecto de Google Cloud; cambia «sin cuentas»);
  - otras carreras.

**Datos y reglas:**
- Confirmar las reglas con quienes cursan; cada una trae su lista de dudas.
- Los datos que la facultad no publica se dejan configurables: horas de electivas por nivel, correlativas de las electivas del plan 2023, requisitos del título intermedio, fechas de inscripción a cursado y mesas por materia.

**Diseño:** escala de tipografía, animaciones y la pasada final.

**Dependencias:** `npm audit` da 0 en producción. Los 5 avisos son de las herramientas de compilación (`workbox-build` y otros) y no se fuerzan, porque `npm audit fix --force` rompe `workbox-build`.

## Puesta en marcha de «Contanos» (ya hecha, para reponerla)

Variables en Vercel, en **Production** y **Preview** (después de cambiarlas hay que volver a desplegar):
- `GITHUB_TOKEN`: *fine-grained token* con acceso solo a `Regu-feedback` y permiso Issues: Read and write. Anotar el vencimiento: ______.
- `FEEDBACK_REPO`: `Facundo-Gauna/Regu-feedback` (owner/repo, sin link ni `.git`).
- `ORIGENES_PERMITIDOS`: el origen de producción, sin barra final.

El repo `Regu-feedback` es privado y necesita las etiquetas `error`, `regla`, `idea` y `otro`. Para recibir avisos por email de los issues hay que activar «Your own updates» en GitHub, porque se crean con tu token.

**Si falla:** el log de la función en Vercel dice «feedback: GitHub respondió N: motivo». 401 es el token, 403 es el permiso u origen, 404 es el repo o que el token no lo ve, 422 son las etiquetas.

## Decisiones que no hay que revertir sin avisar

- **El ámbar `#F5A800` es solo para la marca y la acción principal.** Los estados usan otros colores; «Cursando» es violeta.
- **Nunca se promete un resultado.** «Qué te falta» dice si por las **notas** se cumple, no se cumple o todavía no se sabe, siempre «según la planificación 2026». La asistencia, los laboratorios y lo demás van como «depende de vos». Una regla con dudas se muestra «A confirmar», y una que no se puede expresar sin interpretar queda como texto.
- **Las electivas con datos sin confirmar no figuran como habilitadas.**
- **El estado de una materia se calcula, no se guarda.**
- **Los datos son locales y sin cuentas.** Nada sale del dispositivo salvo lo que mandás desde «Contanos». «Guardar directo en tu Drive» es opcional y vive en el plan 0.3.
- **Las cursadas se fechan «hoy» con tope en el fin del cuatrimestre.**
- **Regu no es una app oficial de la UTN:** no usa su logo y la fuente de verdad es autogestión.
- **No sondear los servidores de la facultad** sin que el usuario lo pida.
- **No ejecutar binarios descargados.**
- **UI en español rioplatense,** con el vocabulario de la facultad (aplazo, regular, mesa, promoción).
- **Las fechas:** «12 dic» en listas y tarjetas, fecha larga en el título de Inicio, `12/12/2026` solo en formularios y backup, y el año solo si no es el actual.

## Cómo retomar

```sh
npm install
npm run check      # tipos + datos + tests + compilación
npm run e2e        # Firefox real; hay que compilar antes (check lo hace)
npm run dev        # probar con /?ejemplo=1
```

- **Metodología:** el trabajo grande se lleva en `odd/tasks/<versión>.md`, con especificaciones que citan al usuario textual, tareas con su commit y un log. Un commit por tarea, tests primero (RED y GREEN).
- **Git:** esta máquina no tiene identidad configurada. Los commits se hacen con `git -c user.name="Facundo Gauna" -c user.email="facundogauna06@gmail.com" commit`. Push y PR los decide el usuario.
- **Probar en el celular por USB:**
  - activar la depuración USB y elegir «Transferencia de archivos»;
  - `npx vite preview --port 4173`, `adb reverse tcp:4173 tcp:4173` y `adb forward tcp:9222 localabstract:chrome_devtools_remote`;
  - controlar solo la pestaña de `localhost:4173` por el protocolo de depuración (nunca las otras pestañas del usuario);
  - al terminar, borrar los datos del origen `localhost:4173` del celular y quitar los puertos.
- **El service worker no se registra con `?ejemplo=1`:** para probarlo usar la app en modo real.

## Dónde está cada cosa

- Planes de trabajo: `odd/tasks/` (0.1, problemas 0.1, 0.2, 0.2.1, 0.3).
- Visión, modelo y reglas del reglamento: [`docs/idea.md`](docs/idea.md); requisitos: [`docs/prd.md`](docs/prd.md); fuentes: [`docs/investigacion.md`](docs/investigacion.md).
- Formato de los datos y las reglas: [`datos/README.md`](datos/README.md).
- Producto y marca: [`PRODUCT.md`](PRODUCT.md) y [`DESIGN.md`](DESIGN.md).
- Pedidos de usuarios y sus problemas: `cambios/`.
