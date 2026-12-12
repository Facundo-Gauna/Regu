# Estado del proyecto

> Foto del **7/12/2026**, para retomar en otra sesión sin releer nada. Si algo de acá contradice al código, manda el código.

## En una línea

Regu es una PWA personal, local y sin cuentas que le dice a un estudiante de la UTN FRVM (Ingeniería en Sistemas de Información, planes 2023 y 2008, o Ingeniería Electrónica, plan 2023) qué puede cursar, qué puede rendir y cómo viene en cada materia. Producción: https://regu-utn-frvm.vercel.app/ (rama `main`).

## Dónde estamos

- **`main`** tiene la **0.2.1** (PRs #2, #3 y #4 mergeados; producción la sirve). `npm run check` pasa con 321 tests y `npm run e2e` con 50 de 50.
- **Revisión nativa de la 0.2: aprobada.** Quedan 3 hallazgos sin bloquear, para más adelante: un aviso de otra pestaña que llega mientras la app todavía carga se pierde (`store.ts:166`), el segundo test de dos pestañas depende del orden (`persistencia.test.ts:264`) y el error al releer desde otra pestaña no se registra (`store.ts:177`).
- **`feat/version-0.3`** (sin pushear, 0.3.0): reglas de 3.er año (7 materias), horarios con aviso de superposición, oferta de básicas de Electrónica, Mecánica, Química y Civil («Dónde se puede cursar» en la materia, sugerencias en Planificar e Inicio; siempre valen las correlativas de Sistemas) y la copia opcional en Google Drive. `npm run check` pasa con 418 tests y `npm run e2e` con 52 de 52. Revisión nativa de Drive aprobada dos veces y verificación independiente hecha.
- **`feat/version-0.4`** (sin pushear, 0.4.0, desde la 0.3): Drive para cualquier cuenta de Google (página pública `/privacidad`, enlazada desde Ajustes y la bienvenida), «Cargar desde Drive» en la bienvenida, registro de planes (cada plan validado por separado; el plan sale del perfil) con **ISI 2023, ISI 2008 y Electrónica 2023** que se eligen al empezar, y oferta («Dónde se puede cursar», Planificar, Inicio) desde cualquier carrera. Los backups y perfiles viejos cargan igual con ISI 2023. Hecho: T1, T2, T2b, T3, T4a, T4, T5, T6, T7 y T8 en lo que son docs y versión; **en curso: T4b** (ajustes de la revisión de T4, otro worker). `npm test` da **500 tests** (500 pasan; medido con T4b todavía en curso, el número puede subir). `npm run check` y `npm run e2e` de la 0.4 todavía sin correr.
- **Falta de la 0.3 (probar en el celular, ahora junto con la 0.4):** probar «Importar» con páginas reales en el celular. Ya no falta «más carreras y su oferta» (hecho en la 0.4 para ISI 2008 y Electrónica). Probar Drive de verdad queda en la lista de la 0.4.
- **Falta de la 0.4:**
  1. **Lo hace el usuario:** publicar la app de Google en la consola: pantalla de consentimiento con página de inicio y política de privacidad (`/privacidad`), dominio `regu-utn-frvm.vercel.app`, y pasarla a «En producción». Mientras no se publique, solo entran los usuarios de prueba. La verificación de marca (logo) es opcional. El permiso `drive.file` no es sensible, así que no hace falta la auditoría de seguridad.
  2. **Pruebas en el celular:** Drive con otra cuenta de Google (conectar, guardar, y «Cargar desde Drive» desde la bienvenida) y la bienvenida eligiendo cada plan (ISI 2023, ISI 2008, Electrónica 2023).
  3. **`npm run e2e`** (hace falta Firefox) y `npm run check` completos al cerrar T4b.
  4. **Decisiones abiertas** (datos a confirmar):
     - Electrónica: el número 43 está repetido en el plan; se marcó `verificar` y se eligió una numeración. Confirmar con autogestión de alguien de Electrónica.
     - ISI 2008: el régimen de los niveles 1 a 3 se muestra «-» (no está en el plan).
     - ISI 2008: la electiva 39 tiene correlativas 36 y 37 por confirmar.
     - Electrónica: los horarios propios no se conocen (la grilla no está en el repo); solo están los de las básicas que ya estaban en la oferta.
     - Electrónica: faltan las reglas de cátedra propias de Electrónica; las reglas cubren solo las básicas compartidas con ISI.
     - Oferta de Electrónica: los horarios de las entradas de Sistemas no están cargados.
     - Equivalencias ISI 2008 → 2023 (cambio de plan): fuera de alcance salvo que se pida.

## Qué hay hecho

| Área | Qué hay |
|---|---|
| Motor | El estado de cada materia se **calcula** (nunca se guarda) desde plan, calendario, hechos cargados y fecha: disponibilidad para cursar y rendir (Ord. 1549), estudiante regular, electivas, títulos |
| Datos de referencia | Planes ISI 2023, ISI 2008 y Electrónica 2023 y calendario 2026/27 transcriptos a mano en `datos/`, con validador; un registro de planes (`src/app/registro-planes.ts`) donde cada plan se valida por separado |
| Reglas de cátedra | ISI 2023: 23 materias (1.er, 2.º y 3.er año) de las planificaciones 2026, todas «a confirmar». 21 se calculan (por notas, por puntos o por partes ponderadas); Análisis Matemático I y II quedan como texto. ISI 2008 reutiliza las de las materias de 2023 que son la misma (15 reglas) y Electrónica 2023 trae 5, de las básicas compartidas con ISI; todas «a confirmar» |
| Pantallas | Inicio (cursada y notas primero), Materias, Materia en pestañas, Plan (mapa con zoom 40–160 % y «Ver completo»), Finales en calendario, Calendario (lista o mes), Progreso, **Planificar** (qué pasa si, sin guardar nada), Cargar, Contanos, Ajustes |
| Notas | Evaluaciones, estructura por partes con ponderaciones, sistemas de notas reutilizables, «Cómo se aprueba» por cursada |
| Horarios | Cada cursada puede tener su horario cargado a mano; si dos se pisan lo avisan Inicio y Planificar |
| Varios planes | Al empezar se elige ISI 2023 (por defecto), ISI 2008 o Electrónica 2023; el plan queda en el perfil y en el backup |
| Otras carreras | Oferta de básicas desde cualquier plan (para ISI: Electrónica, Mecánica, Química y Civil; para Electrónica: Sistemas, Mecánica, Química y Civil): en qué cuatrimestre se dictan con cada una, siempre «a confirmar»; siempre valen las correlativas del plan propio |
| Drive | Copia opcional con cualquier cuenta de Google (cuando la app esté publicada). «Cargar desde Drive» también en la bienvenida. Política pública en `/privacidad` |
| Importar | Ajustes → Tus datos → «Importar de autogestión o del campus». **Se importa:** las notas del campus («Calificaciones → Usuario», `.html` guardado o su código: nota, ponderación, categoría, fecha si está en el nombre; con rango distinto de 0–10 se usa el porcentaje), los finales de «Exámenes» de autogestión (aprobado desde 6, siempre «a confirmar») y las materias de «Materias cursando» (cursada en curso; el cuatrimestre sale del régimen del plan, «sin confirmar»). El «Estado académico» y los totales del campus y las notas de «Materias cursando» se muestran solo como información. **No se importa:** analíticas (solo totales de Metabase) ni inscripción (solo materias habilitadas), ausentes (autogestión no los distingue), equivalencias, asistencia, faltas, notas 0 o fuera de 1 a 10 (se dicen en pantalla). Pantalla de confirmación por materia, choques con «conservar lo mío» por defecto, y la misma validación que un backup antes de guardar. Lector de HTML propio y puro (`src/vista/importar/`), sin dependencias; ejemplos de prueba sintéticos |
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

**Próxima versión:** más carreras (Civil e Industrial después: sus correlativas en una sola columna son ambiguas al rendir) y, si se pide, equivalencias entre planes. Plan de la 0.4 con tareas, tests y riesgos: `odd/tasks/version-0.4.md`.

**Versión anterior** (`odd/tasks/version-0.3.md`, hecha):
- **`odd/tasks/version-0.3.md`:**
  - reglas de 3.er año;
  - horarios con superposición;
  - todas las carreras, empezando por la más sencilla, y **cursar una materia con otra carrera** (en qué cuatrimestre la da cada una);
  - importar de autogestión y del campus (hecho; falta probarlo con páginas reales en el celular y ver cómo se ven un ausente, un desaprobado y una nota en «Materias cursando»);
  - «Conectar Google Drive» como copia opcional (necesita un proyecto de Google Cloud; cambia «sin cuentas» solo para quien lo activa).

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
- **Los datos son locales y sin cuentas de Regu.** Nada sale del dispositivo salvo lo que mandás desde «Contanos» y, solo si activás Drive (opcional), la copia que guardás en tu Google Drive con tu cuenta de Google. Drive es una copia manual: nunca sube solo, permiso `drive.file`, el script de Google se carga solo al tocar «Conectar Google Drive», el token vive solo en memoria y cargar pasa por la misma validación y confirmación que un archivo.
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

- Planes de trabajo: `odd/tasks/` (0.1, problemas 0.1, 0.2, 0.2.1, 0.3, 0.4).
- Visión, modelo y reglas del reglamento: [`docs/idea.md`](docs/idea.md); requisitos: [`docs/prd.md`](docs/prd.md); fuentes: [`docs/investigacion.md`](docs/investigacion.md).
- Formato de los datos y las reglas: [`datos/README.md`](datos/README.md).
- Producto y marca: [`PRODUCT.md`](PRODUCT.md) y [`DESIGN.md`](DESIGN.md).
- Pedidos de usuarios y sus problemas: `cambios/`.
