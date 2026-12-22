# Regu

**Tu cursada en la UTN FRVM, en un solo lugar.**

Regu es una aplicación web personal para estudiantes de la **UTN Facultad Regional Villa María**, hoy de **Ingeniería en Sistemas de Información (planes 2023 y 2008)** y de **Ingeniería Electrónica (plan 2023)**. Responde en un vistazo las preguntas que hoy obligan a cruzar a mano el plan de estudios, el reglamento, las planificaciones de cátedra, autogestión y el campus virtual:

- ¿Qué puedo **cursar** el próximo cuatrimestre?
- ¿Qué puedo **rendir** y hasta cuándo me alcanza la excepción de correlativas?
- ¿Cómo vengo en cada materia?
- ¿Qué fechas tengo encima: turnos de final, inscripciones, cierres?

Es **local y sin cuentas de Regu**: tus datos quedan en tu dispositivo. Solo si activás la copia en Google Drive (opcional, con cualquier cuenta de Google) se usa tu cuenta para guardar una copia del backup.

> **Proyecto independiente. No es una aplicación oficial de la UTN** ni de la Facultad Regional Villa María. Los cálculos siguen la Ordenanza 1549 y las planificaciones de cátedra, pero la fuente de verdad siempre es autogestión.

## Estado

El MVP está **completo y probado**. La **0.4.0** (en `main` desde el 13/12/2026) suma varios planes, «Cargar desde Drive» en la bienvenida y la página pública de privacidad. Las reglas de aprobación de ISI 2023 están cargadas para las 23 materias de **1.er, 2.º y 3.er año**, todavía sin confirmar con la cátedra. El detalle de lo hecho, lo que falta y las decisiones tomadas está en [`ESTADO.md`](ESTADO.md).

## Capturas

<p>
  <img src="docs/capturas/inicio.png" alt="Pantalla de inicio" width="240">
  <img src="docs/capturas/plan.png" alt="Mapa del plan con una materia seleccionada" width="240">
  <img src="docs/capturas/materia.png" alt="Detalle de una materia con sus notas" width="240">
</p>

![Mapa del plan en escritorio](docs/capturas/escritorio.png)

*Capturas del modo de ejemplo, con datos inventados.*

## Qué hace

- **Varias carreras y planes:** al empezar elegís ISI 2023, ISI 2008 o Ingeniería Electrónica 2023 (el plan queda guardado en tu perfil). Cada plan trae sus materias, régimen y correlativas. Los datos de ISI 2008 y de Electrónica son transcripciones nuevas y están **a confirmar**. Las reglas de cátedra de ISI 2008 reutilizan las de las materias de 2023 que son la misma, y las de Electrónica cubren solo las básicas que comparte con ISI; para el resto no hay regla y se dice «a confirmar». Los horarios propios de Electrónica no están cargados.
- **Disponibilidad:** qué podés cursar y qué podés rendir, con el porqué de cada respuesta. Aplica las reglas de la Ord. 1549: correlativas al inscribirse, excepción de las últimas materias, correlativas que no se exigen al rendir dentro del ciclo lectivo siguiente al cursado, límite de 4 aplazos (los ausentes no cuentan) y condición de estudiante regular.
- **Camino de cada materia:** Cursada → Final → Aprobada, con una sola acción por estado. Cuando cursás, contás cómo te fue (promoción, regular o libre) y se ve en el momento.
- **Notas de la cursada y qué te falta:** cargás parciales, trabajos prácticos y recuperatorios; ves el promedio y la mínima. Para las materias de 1.er, 2.º y 3.er año de ISI 2023 (y las que comparten ISI 2008 y Electrónica), la app compara tus notas con la regla de la planificación 2026 de la cátedra (con la fuente y las dudas a la vista) y te dice si por las notas cumplís, no cumplís o todavía no se sabe. La asistencia y los laboratorios los listás aparte porque la app no los conoce. No promete resultados.
- **Mapa del plan:** el plan por año, con los caminos entre materias al elegir una (qué necesita, qué desbloquea).
- **Finales y calendario:** turnos de final, mesas móviles, inscripciones con el cierre a 48 h hábiles, y el calendario académico, que podés completar cuando la facultad publica fechas nuevas.
- **Progreso:** promedios con y sin aplazos, electivas, requisitos y avance hacia el título intermedio y el final.
- **Backup:** exportás e importás tus datos en un archivo. Opcional: «Conectar Google Drive» (Ajustes → Tus datos) guarda y carga ese mismo archivo en tu Drive, solo cuando tocás «Guardar en Drive» o «Cargar desde Drive». «Cargar desde Drive» también está en la **pantalla de bienvenida**: conecta al tocar, lista tus copias de Regu (plan, ingreso y fecha) y crea tu perfil desde la que elijas, con la misma validación y confirmación que un archivo. Funciona con **cualquier cuenta de Google** una vez que la app de Google esté publicada (hoy solo la pueden usar los usuarios de prueba).
- **Importar de autogestión o del campus** (Ajustes → Tus datos): subís el `.html` guardado de «Calificaciones → Usuario» del campus o pegás su código, o pegás el texto de «Exámenes» o de «Materias cursando» de autogestión. Se importan las notas del campus (con su ponderación y la fecha si está en el nombre), los finales rendidos y las materias que cursás. Antes de guardar ves cada materia: la del plan que se eligió (la podés cambiar), el cuatrimestre propuesto, qué no se puede importar y por qué, y lo que choca con lo que ya tenías (por defecto queda lo tuyo). Las páginas se leen en tu dispositivo: no salen de ahí.
- **Cursar con otra carrera:** «Dónde se puede cursar» en cada materia y las sugerencias de Planificar e Inicio funcionan desde cualquier carrera: quien está en Electrónica ve las básicas que se dictan con Sistemas, Mecánica, Química o Civil, y quien está en ISI ve las de Electrónica y las demás. Siempre valen las correlativas de tu plan, y los horarios son aproximados o «sin conocer».
- **Funciona sin conexión** y se instala como app (Android e iOS), con tema claro y oscuro.
- **Mensajes y avisos:** arriba en Inicio aparece un mensaje del momento (inscripciones, fin de cuatrimestre, balance del año). Con «Avisarme» (Ajustes → Avisos) llega también como notificación con la app cerrada: se calcula en el dispositivo, sin servidor, y solo funciona con la app instalada en Chrome, Brave o Edge (en Firefox y en iOS el navegador no lo permite).

## Cómo está pensado

- **Local primero.** Sin cuentas de Regu: los datos viven en IndexedDB y se respaldan en un archivo. La copia en Google Drive es opcional y va directo del navegador a Drive (Google Identity Services y la API REST de Drive, permiso `drive.file`), sin servidor de Regu en el medio: el script de Google se carga recién al tocar «Conectar Google Drive» y el acceso vive solo en memoria (`src/datos/drive.ts`, `src/app/drive.tsx`). Lo único con servidor es «Contanos» (`api/feedback.ts`), para mandar comentarios. Los avisos tampoco usan servidor: el service worker (`src/sw.ts`) los calcula cuando el navegador lo despierta (Periodic Background Sync).
- **Un motor puro.** El estado de una materia **se calcula** a partir de los hechos cargados (cursadas, finales, notas, correcciones) y de la fecha; nunca se guarda. Es una función de `(plan, calendario, datos, fecha)`, así que se prueba con cualquier fecha.
- **Datos de referencia separados de los tuyos.** El plan y el calendario son archivos versionados que se validan al arrancar; tus datos los referencian por id.
- **Varios planes.** Cada plan es un archivo de datos con sus reglas y su oferta, declarado en `src/app/registro-planes.ts` y validado por separado: un plan con datos inválidos se desactiva solo y no rompe a los demás. El plan sale del perfil guardado; los backups y perfiles anteriores (sin plan elegido) cargan con ISI 2023.
- **Honestidad con lo que no se sabe.** Lo que la facultad no publica (horas de electivas, correlativas de las electivas del plan 2023, la grilla de horarios de Electrónica, la numeración de las electivas de Electrónica) queda marcado "por confirmar" y no se presenta como un hecho.

Más en [`docs/idea.md`](docs/idea.md) y [`docs/prd.md`](docs/prd.md).

## Empezar

Requisitos: **Node ≥ 22.12** para compilar y servir la app. Las pruebas ejecutan TypeScript directamente con Node, así que necesitan una versión que lo haga sin opciones extra (**Node 22.18 o más nuevo**); se verificaron con Node 26 y con Node 22.24. Las pruebas en navegador necesitan **Firefox** instalado.

```sh
git clone git@github.com:Facundo-Gauna/Regu.git
cd Regu
npm install
npm run dev
```

Abrí la app con datos de ejemplo en `http://localhost:5173/?ejemplo=1` (se guarda solo en memoria, no toca tus datos).

### Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compila la PWA en `dist/` |
| `npm run preview` | Sirve `dist/` como en producción |
| `npm test` | Tests del motor, los datos, la vista y la persistencia |
| `npm run typecheck` | Chequeo de tipos del motor y de la app |
| `npm run validar-datos` | Valida los planes, sus reglas y su oferta, y el calendario |
| `npm run check` | Tipos + validación + tests + compilación |
| `npm run e2e` | Pruebas de extremo a extremo en un Firefox real (se busca en carpetas fijas del sistema; otra ubicación con `FIREFOX=/ruta/absoluta`) |
| `npm run iconos` | Regenera los íconos desde `src/app/marca.ts` (requiere `rsvg-convert`; otra ubicación con `RSVG_CONVERT=/ruta/absoluta`) |

### Qué cubren las pruebas

`npm run check` corre los tests unitarios (motor, datos, vista, persistencia con IndexedDB simulada). `npm run e2e` maneja la app dentro de un Firefox real, como lo haría una persona: primer uso, cargar y recargar, uso sin conexión, cursadas, finales y notas, calendario, backup (exportar, borrar todo, importar), modo ejemplo y la barra lateral de escritorio. Con `E2E_PREFIJO=/subcarpeta/ npm run e2e` repite todo con la app servida bajo una subcarpeta.

En un Android real (Chrome) se probó la versión 0.2.0; falta probar iOS y Safari. El detalle está en [`docs/pruebas-dispositivo.md`](docs/pruebas-dispositivo.md).

## Deploy en Vercel

Regu es una carpeta de archivos estáticos y funciona sin servidor ni variables de entorno. La excepción es «Contanos», que necesita la función de Vercel y tres variables (ver [`ESTADO.md`](ESTADO.md)). Producción: https://regu-utn-frvm.vercel.app/. La función de «Contanos» ya se verificó en producción; si se vuelve a desplegar desde cero, conviene mandar un mensaje de prueba y mirar su log.

1. En Vercel: **Add New → Project** e importá `Facundo-Gauna/Regu`.
2. El preset es **Vite** (se detecta solo): comando `npm run build`, carpeta de salida `dist`.
3. Usá Node 22 o superior (Ajustes del proyecto → *Node.js Version*).
4. Desplegá. Las rutas usan `#` y las referencias son relativas, así que no hacen falta reglas de reescritura y la app también funciona desde una subcarpeta.

[`vercel.json`](vercel.json) solo define cabeceras de caché: `sw.js` e `index.html` se revalidan siempre (para que las actualizaciones lleguen) y `assets/` se cachea de forma permanente. Para instalarla en el celular y que abra sin conexión hace falta **HTTPS**, que Vercel da por defecto.

## Estructura del repositorio

```
src/
  motor/          Reglas (TypeScript puro): estado, disponibilidad, calendario, progreso
  datos/          Datos del usuario: backup, acciones puras, validador, almacén, ejemplo
  vista/          Modelos de vista (filtros, inicio, mapa, agenda, notas, rutas): testeables en Node
  app/            La interfaz (Preact): store, IndexedDB, pantallas, estilos, marca
datos/            Datos de referencia (planes ISI 2023, ISI 2008 y Electrónica 2023, sus reglas y oferta, calendario 2026/27) y esquemas JSON
docs/             Visión, requisitos, investigación de fuentes y capturas
herramientas/     Validador de datos, generador de íconos y prueba e2e
test/             Tests (node:test)
public/           Favicon e íconos de la PWA (generados)
planes/           Solo un README: los documentos de la facultad no se versionan
ESTADO.md         Estado del proyecto y lo que falta
```

## Documentación

| Documento | Contenido |
|---|---|
| [`ESTADO.md`](ESTADO.md) | Qué está hecho, qué falta y qué decisiones no revertir |
| [`docs/idea.md`](docs/idea.md) | Visión, modelo conceptual, reglas del reglamento y decisiones |
| [`docs/prd.md`](docs/prd.md) | Requisitos del producto y estado de cada uno |
| [`docs/investigacion.md`](docs/investigacion.md) | Qué dicen las fuentes: Ord. 1549, planes, calendario, planificaciones |
| [`datos/README.md`](datos/README.md) | Formato de los datos de referencia y del backup |
| [`planes/README.md`](planes/README.md) | De dónde salen los documentos de la facultad |

## Límites conocidos

- **Dos pestañas a la vez** (la app instalada y una pestaña del navegador): se avisan entre sí y cada una vuelve a leer lo que guardó la otra. Si las dos cambian algo en el mismo instante, puede ganar la última en guardar, así que conviene usar una por vez.
- **Los datos de referencia son una transcripción a mano** de documentos publicados por la facultad, y varios son imágenes escaneadas. Las dudas están marcadas en la app (Ajustes → Datos de referencia).
- **No hay conexión con autogestión ni con el campus virtual.** Un navegador no puede leer esos sitios sin que lo permitan, y entrar con tu usuario implicaría guardar credenciales en un servidor. Por eso se importa subiendo la página guardada o pegando su texto.

## Privacidad

Nada sale de tu dispositivo salvo lo que vos mandás desde «Contanos» y, si la activás, la copia que vos guardás en tu Google Drive. No hay cuentas de Regu ni analíticas. El texto completo de privacidad es público en `/privacidad` (https://regu-utn-frvm.vercel.app/privacidad), enlazado desde la bienvenida y desde Ajustes, y se puede abrir sin instalar la app. Tus datos están en el almacenamiento del navegador; el backup en un archivo es lo que los recupera si el navegador los borra.

**Copia en Google Drive (opcional).** Usarla significa iniciar sesión con tu cuenta de Google (cualquiera, cuando la app de Google esté publicada; mientras esté «en prueba» solo entran los usuarios de prueba). Regu pide solo el permiso `drive.file`: ve y modifica únicamente los archivos que crea ella, no el resto de tu Drive. La app no sube nada sola: guarda o carga la copia solo cuando tocás el botón, y cargarla pasa por la misma validación y confirmación que elegir un archivo. El acceso que da Google se guarda solo en la memoria de la app (se pierde al cerrarla, dura cerca de una hora) y «Desconectar» lo revoca. Mientras no toques «Conectar Google Drive», la app no hace ningún pedido a Google. Se guarda un solo archivo por plan y año de ingreso, con el nombre largo del backup; las versiones anteriores quedan un tiempo en el historial de versiones de Drive. Si la copia de Drive cambió desde la última vez que este dispositivo la guardó o cargó (por ejemplo, la guardaste desde otro), Regu pregunta antes de reemplazarla; para eso compara con la fecha que dio Drive, no con el reloj del dispositivo. Si Google o Drive no contestan, la operación se corta sola (5 minutos al conectar, 30 segundos por pedido) y «Desconectar» anda siempre. No se carga una copia de más de 10 MB.

## Marca y créditos

La marca "regu" está dibujada con trazos propios y toma los colores y el estilo de la UTN FRVM (ámbar `#F5A800`, negro y blanco). **No usa el logo ni el asterisco oficial de la UTN.** Las tipografías son [Montserrat](https://github.com/JulietaUla/Montserrat) y Fraunces (titulares), las dos con licencia SIL Open Font License; los textos de las licencias están en [`src/app/fuentes/MONTSERRAT-OFL.txt`](src/app/fuentes/MONTSERRAT-OFL.txt) y [`src/app/fuentes/FRAUNCES-OFL.txt`](src/app/fuentes/FRAUNCES-OFL.txt). Las ordenanzas, planes y planificaciones son de la UTN FRVM.

## Licencia

[MIT](LICENSE). La marca «regu» y los documentos de la UTN FRVM que se citan no están cubiertos por esta licencia: las ordenanzas, planes y planificaciones son de la facultad.
