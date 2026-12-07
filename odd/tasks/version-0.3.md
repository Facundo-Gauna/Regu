# Versión 0.3: Drive, importar, horarios, 3.er año y otras carreras

Mejoras después de la 0.2.1. Rama `feat/version-0.3`, un commit por tarea; las de riesgo alto van en un commit solo.
Orden propuesto: reglas de 3.er año (solo datos) → horarios → importar pegando → Drive → otras carreras.
**Estado: plan, sin empezar.** Antes de implementar hacen falta las decisiones y los materiales que pide cada tarea.

## Specs

- S1 (Drive directo): respuesta del usuario «Arreglar + guardar directo en tu Drive». Pedido original (problemas 0.1, S8): «almacenar la data.json en el drive del usuario que utiliza la cuenta, obviamente tiene que estar la opcion de cargar y guardar, ademas de que el nombre del archivo debe ser indicativo y largo para evitar perdidas de datos [...] me interesa la idea mientras sea gratis».
- S2 (importar pegando): «Importar pegando de autogestión»
- S3 (horarios): «Horarios y superposición»
- S4 (reglas de 3.er año): «Reglas de 3.er año»
- S5 (otras carreras): «Base para otras carreras»

## Tasks

- [ ] T1 S4 transcribir las reglas de 3.er año desde `planes/descargas/planificaciones/`, todas a confirmar, con tests por materia como en la 0.2 (worker)
- [ ] T2 S3 horarios por comisión:
  - cargados a mano en la cursada (día, hora de inicio y de fin);
  - Planificar e Inicio avisan si dos se pisan;
  - una función pura de superposición con tests (inline)
- [ ] T3 S2 importar pegando: un analizador puro del texto de autogestión y del campus que propone cursadas, finales y notas; la persona revisa y confirma antes de guardar. **Bloqueada:** necesita capturas o texto copiado de cada pantalla con los datos personales tapados (worker)
- [ ] T4 S1 «Conectar Google Drive»: guardar y cargar el backup en tu Drive con Google Identity Services, solo desde el navegador y con el permiso `drive.file` (solo los archivos que crea Regu). Mismo nombre largo de archivo que el backup. Risk: item 2 (credenciales y permisos) e item 3 (cambia la promesa «sin cuentas»), así que va en un commit solo, con verificación independiente y revisión nativa. **Bloqueada:** necesita que crees un proyecto en Google Cloud (gratis) con un ID de cliente OAuth para el origen de Vercel (inline)
- [ ] T5 S5 base para otras carreras:
  - el plan elegido se toma de los datos;
  - se transcribe un segundo plan (por ejemplo Electrónica 2023, desde `planes/`);
  - correlativas y disponibilidad, sin «qué te falta».

  Risk: item 3, porque toca el formato del perfil y del backup que ya se usan: commit solo y una migración probada (worker)
- [ ] T6 docs, versión 0.3.0 y prueba en el celular (inline)

## Cómo se ataca

- **Tests.**
  - Cada regla nueva lleva primero su test RED, igual que en la 0.2.
  - Los analizadores (T3) se prueban con texto real y anonimizado como datos de prueba.
  - Superposición de horarios (T2), con casos de borde: horarios contiguos, misma hora y materias anuales.
  - Drive (T4): la lógica (nombre del archivo, versión, qué hacer con un archivo más viejo) es pura y con tests. La conexión con Google se prueba a mano en el celular.
  - Otras carreras (T5): un test de migración para los backups viejos, que tienen que seguir cargando igual.
- **Workers:** T1, T3 y T5 son independientes y pesadas: van con workers cuando estén desbloqueadas. T2 y T4 van inline.

## Decisiones abiertas (antes de implementar)

1. **Drive:** aceptar el login de Google, solo para quien lo active, cambia «sin cuentas» en README, PRODUCT y ESTADO. Además, ¿se sigue guardando todo en el dispositivo, o es Drive en lugar de eso? Mi propuesta: Drive como copia opcional, y los datos siguen en el dispositivo.
2. **Importar:** ¿de qué pantallas exactamente? Por ejemplo, el historial académico de autogestión y las notas de cada aula del campus.
3. **Otras carreras:** ¿cuál primero?

## Log

- L1: ver `odd/tasks/version-0.2.1.md` L1 y L2: pedido y respuestas del usuario.
- L2: se puede hacer gratis: Google Identity Services y la API de Drive no tienen costo para este uso. Sin confirmar: si el permiso `drive.file` necesita que Google verifique la app para publicarla. Antes de prometerlo, se revisa en la consola de Google Cloud.
