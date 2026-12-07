# Versión 0.3: reglas de 3.er año, horarios, otras carreras, cursar con otra carrera, importar y Drive

Mejoras después de la 0.2.1 (mergeada en `main`, PR #4). Rama `feat/version-0.3`, un commit por tarea; las de riesgo alto van en un commit solo.
Orden: reglas de 3.er año y horarios (en paralelo) → elegir la carrera más sencilla → base para varias carreras → cursar con otra carrera → resto de carreras → importar → Drive.
**Estado: en curso. T1 y T2 arrancan en esta sesión; T3 y T4 esperan materiales.**

## Specs

- S1 (Drive directo): «Arreglar + guardar directo en tu Drive». Pedido original (problemas 0.1, S8): «almacenar la data.json en el drive del usuario que utiliza la cuenta, obviamente tiene que estar la opcion de cargar y guardar, ademas de que el nombre del archivo debe ser indicativo y largo para evitar perdidas de datos [...] me interesa la idea mientras sea gratis». Decisión: «Copia opcional (recomendado)»: los datos siguen en el dispositivo y Drive guarda y carga el backup cuando la persona toca un botón.
- S2 (importar pegando): «Importar pegando de autogestión». Alcance: «Todo, incluso notas del campus».
- S3 (horarios): «Horarios y superposición»
- S4 (reglas de 3.er año): «Reglas de 3.er año»
- S5 (otras carreras): «Base para otras carreras». Respuesta: «Implementa primero la que sea mas sencilla segun ya lo hecho pero luego ten en cuenta que habria que implementar todas las carreras con los planes.»
- S6 (cursar con otra carrera): «ten en cuente de preparar el sistema para que notifique si por ejemplo puedo cursar una materia en el 1C con los de sistemas o con los de electronica en el 2C y demas ya que puedes obviamente cursar materias con otras carreras, el sistema debe simplificar esto y este caso de uso es uno de los mas importante del sistema.»

## Tasks

- [x] T1 S4 reglas de cátedra de 3.er año (7 materias) desde `planes/descargas/planificaciones/`, todas a confirmar, con tests por materia como en la 0.2 (worker)
- [x] T2 S3 horarios por comisión: día, hora de inicio y de fin cargados a mano en la cursada; una función pura de superposición con tests (contiguos, misma hora, anuales); Planificar e Inicio avisan si dos se pisan (worker)
- [x] T3 S5 elegir la carrera más sencilla de agregar según lo hecho: comparar los planes 2023 de `planes/` con ISI 2023 (materias comunes, régimen, correlativas) y `planes/descargas/basicas.xlsx` (explore)
- [x] T4 S5 S6 oferta de básicas de Electrónica: un archivo de datos nuevo (por ejemplo `datos/oferta/utn-frvm-2026.json`) con validador y tests, que dice qué materias de ISI se dictan también en Electrónica (solo las básicas comunes, no el plan completo), en qué cuatrimestre (régimen del plan de Electrónica 2023) y con qué horario. Horario: el de `planes/descargas/basicas.xlsx` para el 2C 2026; si no hay dato, «sin conocer». Datos no oficiales, «a confirmar». No cambia el perfil ni el backup (inline)
- [ ] T5 S6 cursar con otra carrera, en la app: la materia dice dónde se puede cursar («1C con Sistemas o 2C con Electrónica»), Planificar e Inicio lo usan para sugerir cuándo cursarla. Siempre valen las correlativas de tu carrera (ISI). El horario se muestra como aproximado («puede cambiar») o «sin conocer»; el aviso de superposición usa solo horarios conocidos (inline)
- [ ] T6 S5 S6 las básicas del resto de las carreras (Mecánica, Química, después las otras), con el mismo formato que T4 (worker por carrera)
- [ ] T7 S2 importar pegando: analizador puro del texto del historial académico, del estado de cursadas de autogestión y de las notas de cada aula del campus; propone cursadas, finales y notas y la persona confirma antes de guardar. **Bloqueada:** necesita el formato real de cada pantalla (ver decisión abierta 4) (worker)
- [x] T8 S1 «Conectar Google Drive» como copia opcional: guardar y cargar el backup con Google Identity Services y permiso `drive.file`, mismo nombre largo. Risk: item 2 (credenciales) e item 3 (cambia «sin cuentas» para quien lo activa): commit solo, verificación independiente y revisión nativa. La app sigue en Vercel: solo hace falta, en el proyecto de Google Cloud del usuario, activar la API de Drive, configurar la pantalla de consentimiento y crear un ID de cliente OAuth «Aplicación web» con los orígenes `https://regu-utn-frvm.vercel.app` y `http://localhost:5173`. **Bloqueada:** hasta tener ese ID de cliente (inline)
- [ ] T9 docs (README, PRODUCT, ESTADO), versión 0.3.0 y prueba en el celular (inline)

## Cómo se ataca

- **Tests.** Cada regla nueva lleva primero su test RED. Superposición de horarios con casos de borde. Analizadores con texto real anonimizado. Drive: la lógica pura con tests y la conexión a mano. Varias carreras: test de migración para que los backups viejos carguen igual. Cursar con otra carrera: tests de la oferta por cuatrimestre y de que nunca se sugiera una comisión que la persona no puede cursar por correlativas.
- **Workers:** T1 y T2 son independientes y van juntos en segundo plano. T6 va por carrera.

## Decisiones

- **Resueltas (L9):** primero Electrónica y solo sus básicas; valen las correlativas de la carrera en la que estás anotado (ISI); horario «sin conocer» si no hay dato, y si lo hay, aproximado porque puede cambiar.

## Decisiones abiertas

1. **Permiso para cursar con otra carrera (T5):** confirmar con la facultad si cualquier básica común se puede cursar con otra carrera y si hace falta pedirlo (la Ord. 1549 está escaneada y no se pudo leer). Mientras tanto la app lo dice «a confirmar».
2. **Horarios del 1C:** no hay grilla del 1C en el repo (solo la del 2C 2026); hasta conseguirla, el 1C queda «sin conocer».
3. **Drive (T8):** confirmar en la consola si el permiso `drive.file` pide que Google verifique la app para salir del modo de prueba.
4. **Importar (T7):** de dónde sale el formato real de autogestión y del campus (ver L9).

## Log

- L1: ver `odd/tasks/version-0.2.1.md` L1 y L2: pedido y respuestas del usuario.
- L2: se puede hacer gratis: Google Identity Services y la API de Drive no tienen costo para este uso. Sin confirmar: si el permiso `drive.file` necesita que Google verifique la app para publicarla.
- L3: respuestas del usuario (7/12/2026): Drive «Copia opcional (recomendado)»; importar «Todo, incluso notas del campus»; otras carreras: «Implementa primero la que sea mas sencilla segun ya lo hecho pero luego ten en cuenta que habria que implementar todas las carreras con los planes. Con esto plantedo ten en cuente de preparar el sistema para que notifique si por ejemplo puedo cursar una materia en el 1C con los de sistemas o con los de electronica en el 2C y demas ya que puedes obviamente cursar materias con otras carreras, el sistema debe simplificar esto y este caso de uso es uno de los mas importante del sistema.»; alcance de la sesión: «Plan + reglas de 3.er año y horarios».
- L4 (T3, evidencia): se extrajo el texto de los planes a `planes/texto/` (ignorado por git). Electrónica 2023 es la más sencilla útil: mismas tres columnas de correlativas que ISI, régimen en todas las materias y 11 básicas con el mismo nombre (AGA, AM I y II, Ing. y Sociedad, Física I y II, Prob. y Est., Inglés I y II, Legislación, Economía). Rarezas: el número 43 repetido, una materia sin número y la PPS de 200 h. Siguen Mecánica y Química. Civil, Industrial, Programación y Negociación tienen una sola columna «para cursar y rendir» y quedan para después. `basicas.xlsx` es la grilla del 2C 2026 de las básicas por carrera: por ejemplo AM II la da Electrónica en el 2C (ISI en el 1C), Ing. y Sociedad Química en el 2C, Economía y Legislación Mecánica en el 2C; además hay comisiones de AM I, AGA y AM II en el 2C para varias carreras.
- L5 (T1): el plan tiene 7 materias de 3.er año, no 8 (el otro ítem de nivel 3 es el paquete de electivas). Las 7 reglas son por notas y «a confirmar»; 4 no calculan la regularidad porque el texto no da un número sin interpretar. Comunicaciones de Datos regulariza con promedio 4, verificado en la planificación: «igual o mayor a 4 (40%)».
- L6 (T2): una cursada puede tener horarios (día, desde, hasta); dos cursadas vigentes del mismo ciclo y cuatrimestre (la anual cuenta en los dos) se avisan si se pisan; contiguos no se pisan. Riesgo aceptado: un backup con horarios cargado en la 0.2.1 pierde los horarios sin avisar (la app instalada se actualiza sola, así que no debería pasar).
- L7 (T1): dos pruebas e2e de notas usaban materias del estudiante de ejemplo que ahora tienen regla; pasan a Legislación y Programación Avanzada (sin regla), como en la 0.2 (`cf081fd`). `npm run check` 348 tests y `npm run e2e` 50 de 50.
- L8 (T2): mirado en el Moto g56: los campos de hora salían sin el estilo de la app; se suma `input[type='time']` al estilo común. El formato «8:00 AM» lo pone Chrome según el idioma del sistema. `npm run check` 348 tests y `npm run e2e` 50 de 50 antes de ese ajuste de CSS.
- L9: respuestas del usuario (7/12/2026): «1. continua con electronica 2.1 implementemos solamente las basicas por ahora 2.2 las correlativas que valen son las de la carrera que estas anotado es decir ing en sistemas pero curso con los de electronica por ejemplo una materia. 2.3 Deja el horario como indefinido o sin conocer cuando no se tiene el dato sino se debe indicar medianamente ya que a veces puede cambiar el horario. 3. Puedes analizar el sistema poniendo notas y tomar el texto de alli no hace falta que te envie el texto, de igual manera dime para que servira esto? 4. Ya tengo cuenta en google cloud pero tengo que sacar la app de vercel y desplegarla en google o como??». Consecuencia: T4 ya no transcribe el plan completo de Electrónica ni cambia el perfil o el backup, así que deja de ser riesgo alto.
- L10: el usuario configuró Google Cloud y dio el ID de cliente OAuth (público, va dentro de la app): `176324339169-p01hrplj17n4h5guetg8c5vavtggce09.apps.googleusercontent.com`. Pedido: «Continua con todo lo planeado y tambien lo del drive.» Se hacen T4, T5, T6 y T8 (T7 sigue bloqueada: falta el formato real de las pantallas).
- L11 (T4): `datos/oferta/utn-frvm-2026.json` con 11 básicas de Electrónica (AGA, AM I, Ing. y Sociedad, Física II, Prob. y Estadística, Legislación y Economía en 1C; AM II y Física I en 2C; Inglés I y II anuales), cuatrimestre leído del plan escaneado y revisado por el orquestador contra la imagen. Horarios solo para AM II (mié y vie 14:00–17:20) y Física I (mar y jue 18:15–21:35), tomados de las celdas de `basicas.xlsx`; el resto `null` («sin conocer»). Todo «a confirmar». Pendiente de formato: la hoja oculta «Solo profes» del xlsx nombra comisiones de AGA y AM I en el 2C para Electrónica; hoy el formato admite una sola oferta por (materia, carrera). Si T5 lo necesita, la oferta pasa a una lista de cuatrimestres.
- L12 (T8): «Copia en Google Drive» en Ajustes → Tus datos. Un archivo vivo por plan + año de ingreso (etiquetas ocultas `appProperties`, nombre largo actualizado en cada guardado), historial de versiones de Drive. Token solo en memoria, script de Google cargado solo al tocar «Conectar», scope `drive.file`, sin dependencias nuevas, sin CSP. Cargar pasa por la misma validación y confirmación que «Elegir archivo de backup». Riesgo: item 2 y 3; verificación independiente y revisión nativa antes de dar por buena. Falta probar a mano con Google en el celular.
