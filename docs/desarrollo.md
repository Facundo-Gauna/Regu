# Regu por dentro

Todo lo técnico para correr, probar, desplegar o mejorar Regu. Si solo querés usarla, entrá a **https://regu-utn-frvm.vercel.app/**.

## Cómo está pensado

- **Local primero.** Sin cuentas de Regu: los datos viven en IndexedDB y se respaldan en un archivo. La copia en Google Drive es opcional y va directo del navegador a Drive (Google Identity Services y la API REST de Drive, permiso `drive.file`), sin servidor de Regu en el medio: el script de Google se carga recién al tocar «Conectar Google Drive» y el acceso vive solo en memoria (`src/datos/drive.ts`, `src/app/drive.tsx`). Lo único con servidor es «Contanos» (`api/feedback.ts`). Los avisos tampoco usan servidor: el service worker (`src/sw.ts`) los calcula cuando el navegador lo despierta (Periodic Background Sync).
- **Un motor puro.** El estado de una materia **se calcula** a partir de los hechos cargados (cursadas, finales, notas, correcciones) y de la fecha; nunca se guarda. Es una función de `(plan, calendario, datos, fecha)`, así que se prueba con cualquier fecha.
- **Datos de referencia separados de los tuyos.** El plan y el calendario son archivos versionados que se validan al arrancar; tus datos los referencian por id.
- **Varios planes.** Cada plan es un archivo de datos con sus reglas y su oferta, declarado en `src/app/registro-planes.ts` y validado por separado: un plan con datos inválidos se desactiva solo y no rompe a los demás. Los backups y perfiles anteriores (sin plan elegido) cargan con ISI 2023.
- **Honestidad con lo que no se sabe.** Lo que la facultad no publica (horas de electivas, correlativas de las electivas del plan 2023, la grilla de horarios de Electrónica, la numeración de las electivas de Electrónica) queda marcado «por confirmar» y no se presenta como un hecho.
- **Reglamento.** Disponibilidad según la Ord. 1549: correlativas al inscribirse, excepción de las últimas materias, correlativas que no se exigen al rendir dentro del ciclo lectivo siguiente al cursado, límite de 4 aplazos (los ausentes no cuentan) y condición de estudiante regular.

## Empezar

Requisitos: **Node 22.18 o más nuevo** (las pruebas ejecutan TypeScript directo con Node). Las pruebas en navegador necesitan **Firefox**.

```sh
git clone git@github.com:Facundo-Gauna/Regu.git
cd Regu
npm install
npm run dev
```

Con datos de ejemplo: `http://localhost:5173/?ejemplo=1` (se guarda solo en memoria, no toca tus datos).

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compila la PWA en `dist/` |
| `npm run preview` | Sirve `dist/` como en producción |
| `npm test` | Tests del motor, los datos, la vista y la persistencia |
| `npm run typecheck` | Chequeo de tipos del motor, la app y el service worker |
| `npm run validar-datos` | Valida los planes, sus reglas y su oferta, y el calendario |
| `npm run check` | Tipos + validación + tests + compilación |
| `npm run e2e` | Pruebas de extremo a extremo en un Firefox real (se busca en carpetas fijas del sistema; otra ubicación con `FIREFOX=/ruta/absoluta`) |
| `npm run iconos` | Regenera los íconos desde `src/app/marca.ts` (requiere `rsvg-convert`; otra ubicación con `RSVG_CONVERT=/ruta/absoluta`) |

`npm run e2e` maneja la app dentro de un Firefox real, como lo haría una persona: primer uso, cargar y recargar, uso sin conexión, cursadas, finales y notas, calendario, backup, importar, modo ejemplo y la barra lateral de escritorio. Con `E2E_PREFIJO=/subcarpeta/ npm run e2e` repite todo con la app servida bajo una subcarpeta. Las pruebas en un celular real están en [`pruebas-dispositivo.md`](pruebas-dispositivo.md).

La CI corre las validaciones (`.github/workflows/validaciones.yml`) y el e2e en Firefox, en la raíz y bajo una subcarpeta (`.github/workflows/e2e.yml`), en cada PR y push a `main`; si el e2e falla, sube `.e2e/` como artefacto.

## Estructura

```
src/
  motor/          Reglas (TypeScript puro): estado, disponibilidad, calendario, progreso
  datos/          Datos del usuario: backup, acciones puras, validador, almacén, Drive, ejemplo
  vista/          Modelos de vista (filtros, inicio, mapa, agenda, notas, importar): testeables en Node
  app/            La interfaz (Preact): store, IndexedDB, pantallas, estilos, marca
  sw.ts           Service worker (sin conexión y avisos)
api/              Función de Vercel de «Contanos»
datos/            Planes, reglas, oferta, calendario y esquemas JSON (ver datos/README.md)
herramientas/     Validador de datos, generador de íconos y prueba e2e
test/             Tests (node:test)
public/           Íconos, favicon y la página de privacidad
planes/           Solo un README: los documentos de la facultad no se versionan
```

Más sobre los datos: [`datos/README.md`](../datos/README.md) y [`planes/README.md`](../planes/README.md).

## Deploy en Vercel

Regu es una carpeta de archivos estáticos: funciona sin servidor ni variables de entorno, salvo «Contanos». Producción: https://regu-utn-frvm.vercel.app/.

1. En Vercel: **Add New → Project** e importá `Facundo-Gauna/Regu`.
2. El preset es **Vite** (se detecta solo): `npm run build`, salida `dist`.
3. Node 22 o superior (Ajustes del proyecto → *Node.js Version*).
4. Desplegá. Las rutas usan `#` y las referencias son relativas: no hacen falta reescrituras y la app también funciona desde una subcarpeta.

[`vercel.json`](../vercel.json) solo define cabeceras de caché: `sw.js` e `index.html` se revalidan siempre y `assets/` se cachea para siempre. Para instalarla y que abra sin conexión hace falta **HTTPS** (Vercel lo da por defecto).

**«Contanos»** crea un issue en un repo privado. Cada «Sin confirmar» tiene el botón «Avisar que está mal»: la ruta lleva solo el título, el id de la materia y el tipo de dato (`#/contanos?d=regla&t=…&m=…&k=…`), y la carrera, el plan, el nombre y lo que Regu muestra hoy salen del modelo (`src/vista/feedback-contexto.ts`). Tipos de dato y motivos son listas cerradas, repetidas en `api/feedback.ts` (un test las compara); con un motivo válido el mensaje es opcional. Nunca se mandan notas, historial ni nombre, y los envíos de versiones anteriores se aceptan igual.

**«¿Nos das una mano?»** (`#/contanos/preguntas`) pregunta lo que el plan elegido no aclara. Las preguntas salen de `src/vista/cuestionario.ts`: régimen `null` o inferido, paquetes de electivas sin horas o sin electivas, horas de la PPS y la lista curada `DUDAS` de celdas de correlativas en duda (al agregar un plan, sumar ahí sus dudas; nunca se muestra el texto de `verificar` ni se pregunta por horarios). Cada ronda de hasta 3 es un solo envío `tipo: 'dato'` con carrera, plan y `respuestas` (id, pregunta, respuesta, detalle). Lo contestado y la ronda a medias se guardan solo en `localStorage` (`src/app/cuestionario-guardado.ts`) y «Borrar todos mis datos» los borra. Las respuestas no cambian los datos de Regu: se revisan a mano. Variables en Vercel, en Production y Preview (después de cambiarlas hay que volver a desplegar):

- `GITHUB_TOKEN`: *fine-grained token* con acceso solo al repo de comentarios y permiso Issues: Read and write.
- `FEEDBACK_REPO`: `owner/repo` del repo de comentarios (sin link ni `.git`). Necesita las etiquetas `error`, `regla`, `idea`, `otro` y `dato`.
- `ORIGENES_PERMITIDOS`: el origen de producción, sin barra final.

Si falla, el log de la función dice «feedback: GitHub respondió N: motivo»: 401 es el token, 403 el permiso u origen, 404 el repo, 422 las etiquetas.

## Límites conocidos

- **Dos pestañas a la vez:** se avisan entre sí y releen lo que guardó la otra, pero si las dos cambian algo en el mismo instante puede ganar la última. Conviene usar una por vez.
- **Los datos de referencia son una transcripción a mano** de documentos de la facultad (varios escaneados). Las dudas están marcadas en la app (Ajustes → Datos de referencia).
- **No hay conexión directa con autogestión ni con el campus:** se importa subiendo la página guardada o pegando su texto, que se lee en el dispositivo.

## Privacidad, en detalle

El texto completo está en https://regu-utn-frvm.vercel.app/privacidad. La copia en Drive pide solo `drive.file` (Regu ve únicamente los archivos que crea), no sube nada sola, guarda el acceso solo en memoria y «Desconectar» lo revoca. Si la copia de Drive cambió desde otro dispositivo, Regu pregunta antes de reemplazarla. Los pedidos se cortan solos si Google no contesta (5 minutos al conectar, 30 segundos por pedido) y no se carga una copia de más de 10 MB.

## Marca y créditos

La marca «regu» está dibujada con trazos propios y toma los colores de la UTN FRVM (ámbar `#F5A800`, negro y blanco); **no usa el logo oficial de la UTN**. Tipografías [Montserrat](https://github.com/JulietaUla/Montserrat) y Fraunces, con licencia SIL Open Font License ([`MONTSERRAT-OFL.txt`](../src/app/fuentes/MONTSERRAT-OFL.txt), [`FRAUNCES-OFL.txt`](../src/app/fuentes/FRAUNCES-OFL.txt)). Las ordenanzas, planes y planificaciones son de la UTN FRVM.
