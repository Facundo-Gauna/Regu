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

- [ ] T1 S4 reglas de cátedra de 3.er año (8 materias) desde `planes/descargas/planificaciones/`, todas a confirmar, con tests por materia como en la 0.2 (worker)
- [ ] T2 S3 horarios por comisión: día, hora de inicio y de fin cargados a mano en la cursada; una función pura de superposición con tests (contiguos, misma hora, anuales); Planificar e Inicio avisan si dos se pisan (worker)
- [ ] T3 S5 elegir la carrera más sencilla de agregar según lo hecho: comparar los planes 2023 de `planes/` con ISI 2023 (materias comunes, régimen, correlativas) y `planes/descargas/basicas.xlsx` (explore)
- [ ] T4 S5 base para varias carreras: el plan elegido sale de los datos, se transcribe la carrera de T3, correlativas y disponibilidad. Risk: item 3 (formato del perfil y del backup): commit solo y migración probada (inline o worker según T3)
- [ ] T5 S6 cursar con otra carrera: qué materias se dictan en varias carreras (las básicas comunes) y en qué cuatrimestre las da cada una; la materia dice «la podés cursar en el 1C con Sistemas o en el 2C con Electrónica», y Planificar e Inicio lo usan para sugerir cuándo cursarla. Los datos de equivalencias y cuatrimestres que no sean oficiales quedan «a confirmar» (después de T3 y T4)
- [ ] T6 S5 el resto de las carreras con plan en `planes/`, de a una (worker por carrera, después de T4)
- [ ] T7 S2 importar pegando: analizador puro del texto del historial académico, del estado de cursadas de autogestión y de las notas de cada aula del campus; propone cursadas, finales y notas y la persona confirma antes de guardar. **Bloqueada:** necesita texto copiado de cada pantalla con los datos personales tapados (worker)
- [ ] T8 S1 «Conectar Google Drive» como copia opcional: guardar y cargar el backup con Google Identity Services y permiso `drive.file`, mismo nombre largo. Risk: item 2 (credenciales) e item 3 (cambia «sin cuentas» para quien lo activa): commit solo, verificación independiente y revisión nativa. **Bloqueada:** necesita un proyecto de Google Cloud (gratis) con un ID de cliente OAuth para el origen de Vercel (inline)
- [ ] T9 docs (README, PRODUCT, ESTADO), versión 0.3.0 y prueba en el celular (inline)

## Cómo se ataca

- **Tests.** Cada regla nueva lleva primero su test RED. Superposición de horarios con casos de borde. Analizadores con texto real anonimizado. Drive: la lógica pura con tests y la conexión a mano. Varias carreras: test de migración para que los backups viejos carguen igual. Cursar con otra carrera: tests de la oferta por cuatrimestre y de que nunca se sugiera una comisión que la persona no puede cursar por correlativas.
- **Workers:** T1 y T2 son independientes y van juntos en segundo plano. T6 va por carrera.

## Decisiones abiertas

1. **Cursar con otra carrera (T5):** confirmar con la facultad o con quienes cursan si cualquier materia común se puede cursar con otra carrera o solo las básicas homogéneas, y si hace falta pedir permiso.

## Log

- L1: ver `odd/tasks/version-0.2.1.md` L1 y L2: pedido y respuestas del usuario.
- L2: se puede hacer gratis: Google Identity Services y la API de Drive no tienen costo para este uso. Sin confirmar: si el permiso `drive.file` necesita que Google verifique la app para publicarla.
- L3: respuestas del usuario (7/12/2026): Drive «Copia opcional (recomendado)»; importar «Todo, incluso notas del campus»; otras carreras: «Implementa primero la que sea mas sencilla segun ya lo hecho pero luego ten en cuenta que habria que implementar todas las carreras con los planes. Con esto plantedo ten en cuente de preparar el sistema para que notifique si por ejemplo puedo cursar una materia en el 1C con los de sistemas o con los de electronica en el 2C y demas ya que puedes obviamente cursar materias con otras carreras, el sistema debe simplificar esto y este caso de uso es uno de los mas importante del sistema.»; alcance de la sesión: «Plan + reglas de 3.er año y horarios».
